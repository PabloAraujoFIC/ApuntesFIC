const path = require("path");
const { createHttpError } = require("../utils/errors");
const { LocalStorageDriver } = require("./localStorage");
const { S3StorageDriver } = require("./s3Storage");

function createStorageFromEnv() {
  const driver = String(process.env.STORAGE_DRIVER || "local")
    .trim()
    .toLowerCase();

  if (driver === "s3") {
    const bucket = process.env.S3_BUCKET;
    if (!bucket) {
      throw createHttpError(500, "Falta S3_BUCKET para usar STORAGE_DRIVER=s3.");
    }

    return new S3StorageDriver({
      bucket,
      region: process.env.S3_REGION,
      endpoint: process.env.S3_ENDPOINT,
      accessKeyId: process.env.S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
      prefix: process.env.S3_PREFIX,
      forcePathStyle: String(process.env.S3_FORCE_PATH_STYLE || "false").toLowerCase() === "true",
    });
  }

  if (driver !== "local") {
    throw createHttpError(500, `STORAGE_DRIVER no soportado: ${driver}`);
  }

  const localStoragePath = process.env.LOCAL_STORAGE_PATH || "./data";
  const absolutePath = path.resolve(process.cwd(), localStoragePath);
  return new LocalStorageDriver(absolutePath);
}

module.exports = {
  createStorageFromEnv,
};
