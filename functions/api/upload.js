import { getPositiveInt } from "../_lib/env.js";
import { HttpError, jsonResponse, toErrorResponse } from "../_lib/errors.js";
import { normalizeRelativePath } from "../_lib/path.js";
import { extractFilesFromFormData, getTree, requireBucket, uploadFiles } from "../_lib/r2Storage.js";

export async function onRequestPost(context) {
  try {
    const bucket = requireBucket(context);
    let formData;
    try {
      formData = await context.request.formData();
    } catch {
      throw new HttpError(400, "Formulario no valido.");
    }
    const folderPath = normalizeRelativePath(formData.get("folderPath") || "");
    const files = extractFilesFromFormData(formData);

    if (files.length === 0) {
      throw new HttpError(400, "Selecciona al menos un archivo.");
    }

    const maxFiles = getPositiveInt(context.env.MAX_FILES_PER_UPLOAD, 20);
    if (files.length > maxFiles) {
      throw new HttpError(413, "Se supero el numero maximo de archivos por subida.");
    }

    const maxFileSize = getPositiveInt(context.env.MAX_FILE_SIZE, 25 * 1024 * 1024);
    for (const file of files) {
      if (Number(file.size || 0) > maxFileSize) {
        throw new HttpError(413, "Uno de los archivos supera el limite permitido.");
      }
    }

    const uploaded = await uploadFiles(bucket, folderPath, files);
    const tree = await getTree(bucket);

    return jsonResponse({ uploaded, tree }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
