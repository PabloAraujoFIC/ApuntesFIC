const path = require("path");
const { createHttpError } = require("./errors");

function normalizeRelativePath(value) {
  if (value === undefined || value === null) return "";
  const raw = String(value).trim().replace(/\\/g, "/");
  if (!raw) return "";

  const trimmed = raw.replace(/^\/+|\/+$/g, "");
  if (!trimmed) return "";

  const parts = trimmed.split("/").filter(Boolean);
  for (const part of parts) {
    if (part === "." || part === "..") {
      throw createHttpError(400, "Ruta no valida.");
    }
  }

  return parts.join("/");
}

function assertSafeName(value, fieldLabel = "nombre") {
  const clean = String(value || "").trim();
  if (!clean) {
    throw createHttpError(400, `El ${fieldLabel} es obligatorio.`);
  }

  if (clean === "." || clean === ".." || /[\\/]/.test(clean)) {
    throw createHttpError(400, `El ${fieldLabel} no es valido.`);
  }

  return clean;
}

function sanitizeFileName(value) {
  const base = path.basename(String(value || "").trim());
  const clean = base.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim();
  if (!clean || clean === "." || clean === "..") return "archivo";
  return clean;
}

function joinRelativePath(parentPath, childName) {
  const parent = normalizeRelativePath(parentPath);
  const child = normalizeRelativePath(childName);
  if (!parent) return child;
  if (!child) return parent;
  return `${parent}/${child}`;
}

module.exports = {
  assertSafeName,
  joinRelativePath,
  normalizeRelativePath,
  sanitizeFileName,
};
