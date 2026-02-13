export class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
  }
}

export function toErrorResponse(error) {
  const statusCode = Number(error?.statusCode || 500);
  const message = statusCode >= 500 ? "Error interno del servidor." : error?.message || "Error";

  if (statusCode >= 500) {
    console.error(error);
  }

  return jsonResponse({ error: message }, statusCode);
}

export function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
