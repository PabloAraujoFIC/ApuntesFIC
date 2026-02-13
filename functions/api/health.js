import { jsonResponse, toErrorResponse } from "../_lib/errors.js";
import { requireBucket } from "../_lib/r2Storage.js";

export async function onRequestGet(context) {
  try {
    requireBucket(context);
    return jsonResponse({
      ok: true,
      storageDriver: "r2",
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
