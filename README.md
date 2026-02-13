# Gestor de Carpetas y Archivos

Frontend estatico + backend API para crear carpetas y subir archivos.

## Estructura

- `index.html`: interfaz web.
- `backend/`: API Node.js (Express).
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
