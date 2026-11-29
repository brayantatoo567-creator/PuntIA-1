# Integración administrativa PuntIA

Este módulo se monta en el servidor Express existente; no crea un segundo servidor ni reemplaza las rutas de chat, generación, memoria o diagnóstico.

Variables requeridas:
- ADMIN_PASSWORD: contraseña privada de al menos 12 caracteres.
- ENCRYPTION_KEY: 32 bytes en hexadecimal (64 caracteres); generar con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
- DATABASE_URL: opcional, PostgreSQL/Neon para persistencia compartida. Sin ella usa archivo local.
- OPENAI_MODEL y OPENAI_API_KEY: se mantienen compatibles con la configuración existente. Si OPENAI_API_KEY no está definida, PuntIA usa la clave cifrada guardada desde /admin.

El panel se sirve en /admin. Las claves se cifran con AES-256-GCM. El navegador solo recibe los últimos cuatro caracteres. Configura almacenamiento persistente para PUNTIA_DATA_DIR si no usas PostgreSQL.
