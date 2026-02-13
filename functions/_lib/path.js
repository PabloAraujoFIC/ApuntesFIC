import { HttpError } from "./errors.js";

export function normalizeRelativePath(value) {
  if (value === undefined || value === null) return "";

  const raw = String(value).trim().replace(/\\/g, "/");
  if (!raw) return "";

  const trimmed = raw.replace(/^\/+|\/+$/g, "");
  if (!trimmed) return "";

  const parts = trimmed.split("/").filter(Boolean);
  for (const part of parts) {
    if (part === "." || part === "..") {
      throw new HttpError(400, "Ruta no valida.");
    }
  }

  return parts.join("/");
}

export function assertSafeName(value, fieldLabel = "nombre") {
  const clean = String(value || "").trim();
  if (!clean) {
    throw new HttpError(400, `El ${fieldLabel} es obligatorio.`);
  }

  if (clean === "." || clean === ".." || /[\\/]/.test(clean)) {
    throw new HttpError(400, `El ${fieldLabel} no es valido.`);
  }

  return clean;
}

export function sanitizeFileName(value) {
  const raw = String(value || "").trim();
  const base = raw.split(/[\\/]/).pop() || "";
  const clean = base.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim();
  if (!clean || clean === "." || clean === "..") return "archivo";
  return clean;
}

export function joinRelativePath(parentPath, childName) {
  const parent = normalizeRelativePath(parentPath);
  const child = normalizeRelativePath(childName);
  if (!parent) return child;
  if (!child) return parent;
  return `${parent}/${child}`;
}
