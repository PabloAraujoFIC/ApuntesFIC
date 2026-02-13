const fs = require("fs/promises");
const path = require("path");
const mime = require("mime-types");
const { createHttpError } = require("../utils/errors");
const {
  assertSafeName,
  joinRelativePath,
  normalizeRelativePath,
  sanitizeFileName,
} = require("../utils/pathUtils");

class LocalStorageDriver {
  constructor(baseDir) {
    this.baseDir = path.resolve(baseDir);
  }

  async getTree() {
    await fs.mkdir(this.baseDir, { recursive: true });
    return this.buildFolderNode("", "Inicio");
  }

  async createFolder(parentPath, folderName) {
    const cleanParentPath = normalizeRelativePath(parentPath);
    const cleanFolderName = assertSafeName(folderName, "nombre de carpeta");
    await this.ensureFolderExists(cleanParentPath);

    const targetPath = joinRelativePath(cleanParentPath, cleanFolderName);
    const targetAbsPath = this.resolveSafePath(targetPath);

    try {
      await fs.mkdir(targetAbsPath);
      return { name: cleanFolderName, path: targetPath };
    } catch (error) {
      if (error && error.code === "EEXIST") {
        throw createHttpError(409, "Ya existe una carpeta con ese nombre.");
      }
      throw error;
    }
  }

  async uploadFiles(folderPath, files) {
    const cleanFolderPath = normalizeRelativePath(folderPath);
    await this.ensureFolderExists(cleanFolderPath);

    const folderAbsPath = this.resolveSafePath(cleanFolderPath);
    const uploaded = [];

    for (const file of files) {
      const cleanName = sanitizeFileName(file.originalname);
      const uniqueName = await this.generateUniqueFileName(folderAbsPath, cleanName);
      const destinationAbsPath = path.join(folderAbsPath, uniqueName);
      const destinationPath = joinRelativePath(cleanFolderPath, uniqueName);

      await fs.writeFile(destinationAbsPath, file.buffer);
      uploaded.push({
        name: uniqueName,
        path: destinationPath,
        size: file.size,
        mime: file.mimetype || mime.lookup(uniqueName) || "application/octet-stream",
      });
    }

    return uploaded;
  }

  async ensureFolderExists(relativePath) {
    const absPath = this.resolveSafePath(relativePath);
    try {
      const stats = await fs.stat(absPath);
      if (!stats.isDirectory()) {
        throw createHttpError(400, "La ruta seleccionada no es una carpeta.");
      }
    } catch (error) {
      if (error && error.code === "ENOENT") {
        throw createHttpError(404, "La carpeta seleccionada no existe.");
      }
      throw error;
    }
  }

  async buildFolderNode(relativePath, displayName) {
    const folderAbsPath = this.resolveSafePath(relativePath);
    const entries = await fs.readdir(folderAbsPath, { withFileTypes: true });

    const folderChildrenPromises = [];
    const fileChildren = [];

    for (const entry of entries) {
      const childPath = joinRelativePath(relativePath, entry.name);
      const childAbsPath = path.join(folderAbsPath, entry.name);

      if (entry.isDirectory()) {
        folderChildrenPromises.push(this.buildFolderNode(childPath, entry.name));
      } else if (entry.isFile()) {
        const stats = await fs.stat(childAbsPath);
        fileChildren.push({
          type: "file",
          name: entry.name,
          path: childPath,
          size: stats.size,
          mime: mime.lookup(entry.name) || "application/octet-stream",
        });
      }
    }

    const folderChildren = await Promise.all(folderChildrenPromises);
    const children = [...folderChildren, ...fileChildren];
    this.sortChildren(children);

    return {
      type: "folder",
      name: displayName,
      path: normalizeRelativePath(relativePath),
      children,
    };
  }

  async generateUniqueFileName(folderAbsPath, fileName) {
    const extension = path.extname(fileName);
    const baseName = extension ? fileName.slice(0, -extension.length) : fileName;
    let candidate = fileName;
    let index = 1;

    while (await this.pathExists(path.join(folderAbsPath, candidate))) {
      candidate = `${baseName} (${index})${extension}`;
      index += 1;
    }

    return candidate;
  }

  async pathExists(absPath) {
    try {
      await fs.access(absPath);
      return true;
    } catch {
      return false;
    }
  }

  resolveSafePath(relativePath) {
    const cleanPath = normalizeRelativePath(relativePath);
    const absPath = path.resolve(this.baseDir, cleanPath);
    if (absPath !== this.baseDir && !absPath.startsWith(`${this.baseDir}${path.sep}`)) {
      throw createHttpError(400, "Ruta no valida.");
    }
    return absPath;
  }

  sortChildren(children) {
    children.sort((a, b) => {
      if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
      return a.name.localeCompare(b.name, "es", { sensitivity: "base" });
    });
  }
}

module.exports = {
  LocalStorageDriver,
};
