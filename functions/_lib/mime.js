const MIME_BY_EXTENSION = {
  txt: "text/plain",
  html: "text/html",
  css: "text/css",
  js: "application/javascript",
  json: "application/json",
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
  zip: "application/zip",
  csv: "text/csv",
  md: "text/markdown",
};

export function detectMimeType(fileName, fallback = "application/octet-stream") {
  const clean = String(fileName || "").trim();
  const dotIndex = clean.lastIndexOf(".");
  if (dotIndex <= 0 || dotIndex === clean.length - 1) return fallback;

  const extension = clean.slice(dotIndex + 1).toLowerCase();
  return MIME_BY_EXTENSION[extension] || fallback;
}
