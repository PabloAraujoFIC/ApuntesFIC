const {
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} = require("@aws-sdk/client-s3");
const mime = require("mime-types");
const { createHttpError } = require("../utils/errors");
const {
  assertSafeName,
  joinRelativePath,
  normalizeRelativePath,
  sanitizeFileName,
} = require("../utils/pathUtils");

class S3StorageDriver {
  constructor(config) {
    this.bucket = config.bucket;
    this.prefix = this.normalizePrefix(config.prefix || "");

    const clientConfig = {
      region: config.region || "us-east-1",
      forcePathStyle: Boolean(config.forcePathStyle),
    };

    if (config.endpoint) clientConfig.endpoint = config.endpoint;
    if (config.accessKeyId && config.secretAccessKey) {
      clientConfig.credentials = {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      };
    }

    this.client = new S3Client(clientConfig);
  }

  async getTree() {
    const objects = await this.listAllObjects();
    const root = { type: "folder", name: "Inicio", path: "", children: [] };
    const folderMap = new Map([["", root]]);

    for (const object of objects) {
      const relativeKey = this.stripPrefix(object.Key || "");
      if (!relativeKey) continue;

      const parts = relativeKey.split("/").filter(Boolean);
      if (parts.length === 0) continue;

      const maybeMarker = parts[parts.length - 1];
      if (maybeMarker === ".folder") {
        this.ensureFolder(folderMap, parts.slice(0, -1));
        continue;
      }

      const folderParts = parts.slice(0, -1);
      const folderNode = this.ensureFolder(folderMap, folderParts);
      const fileName = parts[parts.length - 1];
      const filePath = joinRelativePath(folderNode.path, fileName);

      folderNode.children.push({
        type: "file",
        name: fileName,
        path: filePath,
        size: object.Size || 0,
        mime: mime.lookup(fileName) || "application/octet-stream",
      });
    }

    this.sortTree(root);
    return root;
  }

  async createFolder(parentPath, folderName) {
    const cleanParentPath = normalizeRelativePath(parentPath);
    const cleanFolderName = assertSafeName(folderName, "nombre de carpeta");

    if (cleanParentPath && !(await this.folderExists(cleanParentPath))) {
      throw createHttpError(404, "La carpeta seleccionada no existe.");
    }

    const targetPath = joinRelativePath(cleanParentPath, cleanFolderName);
    if (await this.folderExists(targetPath)) {
      throw createHttpError(409, "Ya existe una carpeta con ese nombre.");
    }

    const markerKey = this.toObjectKey(joinRelativePath(targetPath, ".folder"));
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: markerKey,
        Body: "",
        ContentType: "text/plain",
      }),
    );

    return { name: cleanFolderName, path: targetPath };
  }

  async uploadFiles(folderPath, files) {
    const cleanFolderPath = normalizeRelativePath(folderPath);
    if (cleanFolderPath && !(await this.folderExists(cleanFolderPath))) {
      throw createHttpError(404, "La carpeta seleccionada no existe.");
    }

    const uploaded = [];
    for (const file of files) {
      const cleanName = sanitizeFileName(file.originalname);
      const uniqueName = await this.generateUniqueFileName(cleanFolderPath, cleanName);
      const filePath = joinRelativePath(cleanFolderPath, uniqueName);
      const key = this.toObjectKey(filePath);

      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype || mime.lookup(uniqueName) || "application/octet-stream",
        }),
      );

      uploaded.push({
        name: uniqueName,
        path: filePath,
        size: file.size,
        mime: file.mimetype || mime.lookup(uniqueName) || "application/octet-stream",
      });
    }

    return uploaded;
  }

  async generateUniqueFileName(folderPath, fileName) {
    const extension = fileName.includes(".") ? fileName.slice(fileName.lastIndexOf(".")) : "";
    const baseName = extension ? fileName.slice(0, -extension.length) : fileName;
    let candidate = fileName;
    let index = 1;

    while (await this.objectExists(joinRelativePath(folderPath, candidate))) {
      candidate = `${baseName} (${index})${extension}`;
      index += 1;
    }

    return candidate;
  }

  async objectExists(pathValue) {
    const key = this.toObjectKey(pathValue);
    try {
      await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );
      return true;
    } catch (error) {
      if (error && (error.name === "NotFound" || error.$metadata?.httpStatusCode === 404)) {
        return false;
      }
      throw error;
    }
  }

  async folderExists(pathValue) {
    const folderPrefix = this.toListPrefix(pathValue);
    const result = await this.client.send(
      new ListObjectsV2Command({
        Bucket: this.bucket,
        Prefix: folderPrefix,
        MaxKeys: 1,
      }),
    );
    return (result.KeyCount || 0) > 0;
  }

  async listAllObjects() {
    const objects = [];
    let continuationToken;

    do {
      const result = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: this.toListPrefix(""),
          ContinuationToken: continuationToken,
        }),
      );

      for (const item of result.Contents || []) {
        objects.push(item);
      }

      continuationToken = result.IsTruncated ? result.NextContinuationToken : undefined;
    } while (continuationToken);

    return objects;
  }

  ensureFolder(folderMap, folderParts) {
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

  sortTree(node) {
    if (!node || node.type !== "folder") return;

    node.children.sort((a, b) => {
      if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
      return a.name.localeCompare(b.name, "es", { sensitivity: "base" });
    });

    for (const child of node.children) {
      if (child.type === "folder") {
        this.sortTree(child);
      }
    }
  }

  normalizePrefix(prefix) {
    return String(prefix || "")
      .trim()
      .replace(/^\/+|\/+$/g, "");
  }

  toObjectKey(pathValue) {
    const cleanPath = normalizeRelativePath(pathValue);
    if (!cleanPath) {
      throw createHttpError(400, "Ruta no valida.");
    }
    if (!this.prefix) return cleanPath;
    return `${this.prefix}/${cleanPath}`;
  }

  toListPrefix(pathValue) {
    const cleanPath = normalizeRelativePath(pathValue);
    if (!this.prefix) return cleanPath ? `${cleanPath}/` : "";
    if (!cleanPath) return `${this.prefix}/`;
    return `${this.prefix}/${cleanPath}/`;
  }

  stripPrefix(key) {
    const cleanKey = String(key || "");
    if (!this.prefix) return cleanKey.replace(/^\/+/, "");

    const expectedPrefix = `${this.prefix}/`;
    if (!cleanKey.startsWith(expectedPrefix)) return "";
    return cleanKey.slice(expectedPrefix.length).replace(/^\/+/, "");
  }
}

module.exports = {
  S3StorageDriver,
};
