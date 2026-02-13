# Gestor de Carpetas y Archivos

Frontend estatico + backend API para crear carpetas y subir archivos.

## Estructura

- `index.html`: interfaz web.
- `backend/`: API Node.js (Express).
- `functions/`: API para Cloudflare Pages Functions.
- `_routes.json`: enruta solo `/api/*` a Functions.
- `backend/src/storage/localStorage.js`: guarda archivos en disco local.
- `backend/src/storage/s3Storage.js`: guarda archivos en S3 compatible (AWS S3, Cloudflare R2, etc).

## Backend local

1. Instalar dependencias:
   - `cd backend`
   - `npm install`
2. Configurar entorno:
   - `cp .env.example .env`
   - Ajustar `CORS_ORIGIN` con el origen del frontend.
   - Mantener `HOST=0.0.0.0` para despliegues en nube.
3. Ejecutar:
   - `npm run dev`
4. API disponible en `http://localhost:3000`.

## Endpoints

- `GET /api/health`
- `GET /api/tree`
- `POST /api/folders` (JSON: `parentPath`, `name`)
- `POST /api/upload` (`multipart/form-data`: `folderPath`, `files[]`)

## Frontend y API en dominios distintos

Por defecto `index.html` usa rutas relativas (`/api`), lo que funciona si frontend y backend comparten dominio.

Si usas frontend y backend separados, define esta variable global antes del script principal:

```html
<script>
  window.APP_API_BASE = "https://api.tu-dominio.com";
</script>
```

## Tu caso: subdominio en GitHub Pages

GitHub Pages solo sirve archivos estaticos, no ejecuta backend Node.js.

Arquitectura recomendada:

1. Frontend en GitHub Pages (tu subdominio actual).
2. Backend en Render/Railway/Fly.io/VM propia.
3. Archivos en S3/R2 desde el backend (`STORAGE_DRIVER=s3`).
4. Configurar `CORS_ORIGIN` al dominio del frontend.

Opcionalmente puedes usar:

- `app.tu-subdominio.com` para frontend (GitHub Pages)
- `api.tu-subdominio.com` para backend (plataforma backend)

## Variables para S3

Configura en `backend/.env`:

- `STORAGE_DRIVER=s3`
- `S3_BUCKET`
- `S3_REGION`
- `S3_ENDPOINT` (si aplica, por ejemplo R2/MinIO)
- `S3_ACCESS_KEY_ID`
- `S3_SECRET_ACCESS_KEY`
- `S3_PREFIX` (opcional)
- `S3_FORCE_PATH_STYLE` (`true`/`false`)

## Cloudflare Pages Functions + R2 (opcion 2)

Con esta opcion no se usa `backend/` en produccion. La API corre en `functions/`.

### Endpoints (Functions)

- `GET /api/health`
- `GET /api/tree`
- `POST /api/folders` (JSON: `parentPath`, `name`)
- `POST /api/upload` (`multipart/form-data`: `folderPath`, `files[]`)

### Estructura de Functions

- `functions/api/health.js`
- `functions/api/tree.js`
- `functions/api/folders.js`
- `functions/api/upload.js`
- `functions/_lib/path.js`
- `functions/_lib/r2Storage.js`
- `functions/_lib/errors.js`
- `functions/_lib/env.js`
- `functions/_lib/mime.js`

### Configuracion en Cloudflare Pages

1. Crea un proyecto Pages conectado a este repo.
2. Build command: vacio.
3. Build output directory: `.`.
4. En `Settings > Bindings`, agrega un bucket R2 con:
   - Binding name: `BUCKET`
   - Bucket: tu bucket de R2
5. En `Settings > Variables and secrets`, agrega:
   - `MAX_FILE_SIZE=26214400`
   - `MAX_FILES_PER_UPLOAD=20`
6. Despliega.

### Nota de Node para Wrangler local

`wrangler@4` requiere Node 20 o superior. Si tienes Node 18, la API seguira funcionando en Cloudflare Pages (deploy por Git), pero no podras ejecutar `wrangler` localmente hasta actualizar Node.
