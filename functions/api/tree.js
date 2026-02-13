import { jsonResponse, toErrorResponse } from "../_lib/errors.js";
import { getTree, requireBucket } from "../_lib/r2Storage.js";

export async function onRequestGet(context) {
  try {
    const bucket = requireBucket(context);
    const tree = await getTree(bucket);
    return jsonResponse({ tree });
  } catch (error) {
    return toErrorResponse(error);
  }
}
