require("dotenv").config();

const cors = require("cors");
const express = require("express");
const multer = require("multer");
const { createStorageFromEnv } = require("./storage");
const { createHttpError } = require("./utils/errors");
const { normalizeRelativePath } = require("./utils/pathUtils");

const app = express();
const port = Number(process.env.PORT || 3000);
const host = String(process.env.HOST || "0.0.0.0");
const storage = createStorageFromEnv();

const corsOrigin = String(process.env.CORS_ORIGIN || "*").trim();
const allowedOrigins =
  corsOrigin === "*"
    ? true
    : corsOrigin
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Number(process.env.MAX_FILE_SIZE || 25 * 1024 * 1024),
    files: Number(process.env.MAX_FILES_PER_UPLOAD || 20),
  },
});

app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    storageDriver: String(process.env.STORAGE_DRIVER || "local").toLowerCase(),
  });
});

app.get(
  "/api/tree",
  asyncHandler(async (_req, res) => {
    const tree = await storage.getTree();
    res.json({ tree });
  }),
);

app.post(
  "/api/folders",
  asyncHandler(async (req, res) => {
    const parentPath = normalizeRelativePath(req.body?.parentPath || "");
    const folderName = req.body?.name;

    const folder = await storage.createFolder(parentPath, folderName);
    const tree = await storage.getTree();

    res.status(201).json({ folder, tree });
  }),
);

app.post(
  "/api/upload",
  upload.array("files"),
  asyncHandler(async (req, res) => {
    const folderPath = normalizeRelativePath(req.body?.folderPath || "");
    const files = req.files || [];

    if (files.length === 0) {
      throw createHttpError(400, "Selecciona al menos un archivo.");
    }

    const uploaded = await storage.uploadFiles(folderPath, files);
    const tree = await storage.getTree();

    res.status(201).json({ uploaded, tree });
  }),
);

app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      res.status(413).json({ error: "Uno de los archivos supera el limite permitido." });
      return;
    }
    if (error.code === "LIMIT_FILE_COUNT") {
      res.status(413).json({ error: "Se supero el numero maximo de archivos por subida." });
      return;
    }
    res.status(400).json({ error: error.message });
    return;
  }

  const statusCode = Number(error.statusCode || 500);
  const message = statusCode >= 500 ? "Error interno del servidor." : error.message;
  if (statusCode >= 500) {
    console.error(error);
  }
  res.status(statusCode).json({ error: message });
});

app.listen(port, host, () => {
  console.log(`Backend escuchando en http://${host}:${port}`);
});

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}
