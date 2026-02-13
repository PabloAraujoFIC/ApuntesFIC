import { HttpError } from "./errors.js";
import { detectMimeType } from "./mime.js";
import {
  assertSafeName,
  joinRelativePath,
  normalizeRelativePath,
  sanitizeFileName,
} from "./path.js";

const FOLDER_MARKER = ".folder";

export function requireBucket(context) {
  const bucket = context?.env?.BUCKET;
  if (!bucket) {
    throw new HttpError(500, "Falta binding R2: BUCKET.");
  }
  return bucket;
}

export async function getTree(bucket) {
  const objects = await listAllObjects(bucket);
  const root = {
    type: "folder",
    name: "Inicio",
    path: "",
    children: [],
  };
  const folderMap = new Map([["", root]]);

  for (const object of objects) {
    const key = normalizeRelativePath(object.key || "");
    if (!key) continue;

    const parts = key.split("/").filter(Boolean);
    if (parts.length === 0) continue;

    const maybeMarker = parts[parts.length - 1];
    if (maybeMarker === FOLDER_MARKER) {
      ensureFolder(folderMap, parts.slice(0, -1));
      continue;
    }

    const folderNode = ensureFolder(folderMap, parts.slice(0, -1));
    const fileName = parts[parts.length - 1];
    const filePath = joinRelativePath(folderNode.path, fileName);

    folderNode.children.push({
      type: "file",
      name: fileName,
      path: filePath,
      size: Number(object.size || 0),
      mime: detectMimeType(fileName),
    });
  }

  sortTree(root);
  return root;
}

export async function createFolder(bucket, parentPath, folderName) {
  const cleanParentPath = normalizeRelativePath(parentPath);
  const cleanFolderName = assertSafeName(folderName, "nombre de carpeta");

  if (cleanParentPath && !(await folderExists(bucket, cleanParentPath))) {
    throw new HttpError(404, "La carpeta seleccionada no existe.");
  }

  const targetPath = joinRelativePath(cleanParentPath, cleanFolderName);
  if ((await folderExists(bucket, targetPath)) || (await objectExists(bucket, targetPath))) {
    throw new HttpError(409, "Ya existe una carpeta con ese nombre.");
  }

  await bucket.put(toMarkerKey(targetPath), "");
  return { name: cleanFolderName, path: targetPath };
}

export async function uploadFiles(bucket, folderPath, files) {
  const cleanFolderPath = normalizeRelativePath(folderPath);
  if (cleanFolderPath && !(await folderExists(bucket, cleanFolderPath))) {
    throw new HttpError(404, "La carpeta seleccionada no existe.");
  }

  const uploaded = [];
  for (const file of files) {
    const safeOriginalName = sanitizeFileName(file.name);
    const uniqueName = await generateUniqueName(bucket, cleanFolderPath, safeOriginalName);
    const destinationPath = joinRelativePath(cleanFolderPath, uniqueName);
    const contentType = file.type || detectMimeType(uniqueName);

    await bucket.put(destinationPath, await file.arrayBuffer(), {
      httpMetadata: {
        contentType,
      },
    });

    uploaded.push({
      name: uniqueName,
      path: destinationPath,
      size: Number(file.size || 0),
      mime: contentType,
    });
  }

  return uploaded;
}

export function extractFilesFromFormData(formData) {
  const entries = formData.getAll("files");
  return entries.filter((item) => item && typeof item.arrayBuffer === "function");
}

export async function folderExists(bucket, folderPath) {
  const cleanFolderPath = normalizeRelativePath(folderPath);
  if (!cleanFolderPath) return true;

  const result = await bucket.list({
    prefix: `${cleanFolderPath}/`,
    limit: 1,
  });

  return (result.objects || []).length > 0;
}

function ensureFolder(folderMap, folderParts) {
  let currentPath = "";
  let currentNode = folderMap.get("");

  for (const part of folderParts) {
    currentPath = joinRelativePath(currentPath, part);
    if (!folderMap.has(currentPath)) {
      const folderNode = {
        type: "folder",
        name: part,
        path: currentPath,
        children: [],
      };
      currentNode.children.push(folderNode);
      folderMap.set(currentPath, folderNode);
    }
    currentNode = folderMap.get(currentPath);
  }

  return currentNode;
}

function sortTree(node) {
  if (!node || node.type !== "folder") return;

  node.children.sort((a, b) => {
    if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
    return a.name.localeCompare(b.name, "es", { sensitivity: "base" });
  });

  for (const child of node.children) {
    if (child.type === "folder") {
      sortTree(child);
    }
  }
}

async function listAllObjects(bucket) {
  const objects = [];
  let cursor = undefined;
  let truncated = true;

  while (truncated) {
    const result = await bucket.list({
      cursor,
      limit: 1000,
    });

    objects.push(...(result.objects || []));
    truncated = Boolean(result.truncated);
    cursor = result.cursor;
  }

  return objects;
}

async function generateUniqueName(bucket, folderPath, fileName) {
  const dotIndex = fileName.lastIndexOf(".");
  const baseName = dotIndex > 0 ? fileName.slice(0, dotIndex) : fileName;
  const extension = dotIndex > 0 ? fileName.slice(dotIndex) : "";

  let candidate = fileName;
  let index = 1;
  while (
    (await objectExists(bucket, joinRelativePath(folderPath, candidate))) ||
    (await folderExists(bucket, joinRelativePath(folderPath, candidate)))
  ) {
    candidate = `${baseName} (${index})${extension}`;
    index += 1;
  }

  return candidate;
}

async function objectExists(bucket, objectKey) {
  const cleanKey = normalizeRelativePath(objectKey);
  if (!cleanKey) return false;
  const head = await bucket.head(cleanKey);
  return Boolean(head);
}

function toMarkerKey(folderPath) {
  const cleanPath = normalizeRelativePath(folderPath);
  if (!cleanPath) {
    throw new HttpError(400, "Ruta no valida.");
  }
  return `${cleanPath}/${FOLDER_MARKER}`;
}
