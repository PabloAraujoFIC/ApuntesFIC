import { HttpError, jsonResponse, toErrorResponse } from "../_lib/errors.js";
import { normalizeRelativePath } from "../_lib/path.js";
import { createFolder, getTree, requireBucket } from "../_lib/r2Storage.js";

export async function onRequestPost(context) {
  try {
    const bucket = requireBucket(context);
    const contentType = context.request.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      throw new HttpError(400, "El cuerpo debe ser JSON.");
    }

    let body;
    try {
      body = await context.request.json();
    } catch {
      throw new HttpError(400, "JSON no valido.");
    }
    const parentPath = normalizeRelativePath(body?.parentPath || "");
    const folderName = body?.name;

    const folder = await createFolder(bucket, parentPath, folderName);
    const tree = await getTree(bucket);

    return jsonResponse({ folder, tree }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
