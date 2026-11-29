# PuntIA 3.1

Asistente web de crochet y amigurumi con chat IA, generador de patrones, auditoría de conteos, diagnóstico visual por imagen, memoria de conversación y empaquetado Android con Capacitor.

## Requisitos

- Node.js 20 o superior.
- npm.
- Una clave de API de OpenAI para chat, generación de patrones y diagnóstico visual.
- Para Android: Java 21, Android SDK y una URL HTTPS pública del backend.

## Instalación local

1. Descarga y descomprime el proyecto.
2. Abre una terminal dentro de la carpeta.
3. Instala dependencias:

   ```bash
   npm install
   ```

4. Copia `.env.example` a `.env` y agrega tu clave:

   ```env
   OPENAI_API_KEY=tu_clave
   OPENAI_MODEL=gpt-4o-mini
   OPENAI_VISION_MODEL=gpt-4o
   PORT=8080
   ```

5. Inicia PuntIA:

   ```bash
   npm start
   ```

6. Abre `http://localhost:8080`.

Sin `OPENAI_API_KEY`, la interfaz y las rutas de estado funcionan, pero las funciones de IA devuelven un mensaje de configuración pendiente. No se incluye ninguna clave dentro del proyecto.

## Pruebas

```bash
npm test
```

Incluye pruebas de aceptación del caso Panda Hamburguesero y cálculos de puntos. La validación automática verifica conteos que puede interpretar; no certifica tensión, tamaño físico, forma final ni que un patrón haya sido tejido.

## Despliegue en Railway u otro hosting

Configura estas variables en el backend:

- `OPENAI_API_KEY` (necesaria para IA).
- `OPENAI_MODEL` (opcional; valor por defecto `gpt-4o-mini`).
- `OPENAI_VISION_MODEL` (opcional; valor por defecto `gpt-4o`).
- `OPENAI_TIMEOUT_MS` (opcional; valor por defecto 45000).
- `PUNTIA_DATA_DIR` (recomendado; ruta del volumen persistente para memoria).
- `PUNTIA_ALLOWED_ORIGINS` (opcional; orígenes web permitidos separados por comas; Capacitor Android ya permite `https://localhost`).
- `DIAGNOSTICS_TOKEN` (opcional; habilita el diagnóstico administrativo protegido).

**Persistencia:** si `DATABASE_URL` está configurada, la memoria conversacional se guarda en PostgreSQL (`puntia_memory` y `puntia_memory_sessions`) y sobrevive a reinicios y despliegues. Sin `DATABASE_URL`, usa un archivo JSON bajo `PUNTIA_DATA_DIR` (o `data/`); ese modo requiere un volumen persistente en hosting. La interfaz de proyectos sigue guardando nombres en el almacenamiento local del navegador.

## Aplicación Android

El repositorio incluye `capacitor.config.json` y el workflow de compilación Android.

1. Despliega primero el backend y confirma que `/api/health` responde por HTTPS.
2. En GitHub, configura la variable de repositorio `PUNTIA_API_BASE_URL` con la URL HTTPS del backend (sin ruta adicional).
3. Ejecuta el workflow **PuntIA Android APK** desde Actions.
4. Descarga el artefacto `puntia-debug-apk` generado por GitHub Actions.

La APK se conecta al backend; no contiene la clave de OpenAI. Sin la URL real del backend no se puede generar una APK funcional conectada a IA.

## Caso Panda Hamburguesero

La aplicación contiene el caso de aceptación `PUNTIA-PANDA-001` para un amigurumi de 19 cm objetivo, nivel intermedio y piezas separadas cosidas. El auditor comprueba aritmética y continuidad de las vueltas reconocidas. La altura de 19 cm y el ajuste final requieren tejer y medir un prototipo físico.

## Límites conocidos

- El diagnóstico visual requiere una imagen válida y un modelo de visión habilitado.
- La IA requiere clave, permisos y cuota de API.
- Sin `DATABASE_URL`, el guardado de memoria en archivo requiere almacenamiento persistente en hosting.
- Los nombres de proyectos visibles en la biblioteca se guardan localmente en el navegador; todavía no se sincronizan entre dispositivos.
- El PDF de patrón se genera mediante la opción de impresión del navegador: selecciona **Guardar como PDF**.
- Las pruebas automatizadas no sustituyen pruebas de uso real en Android ni una muestra tejida.



## Panel administrativo privado

PuntIA incorpora un panel en `/admin`, montado sobre el servidor Express existente. Permite guardar una clave de OpenAI cifrada con AES-256-GCM, probar su conexión, establecer topes diarios de generación y revisar errores recientes. La clave guardada desde el panel tiene prioridad para chat, generación de patrones y diagnóstico visual. Si no hay una clave guardada, PuntIA usa `OPENAI_API_KEY` como alternativa.

Configura en el hosting:

- `ADMIN_PASSWORD`: contraseña de administración (recomendado 12 caracteres o más).
- `ENCRYPTION_KEY`: 32 bytes en hexadecimal (64 caracteres). Genera una con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` y conserva una copia segura; cambiarla impide descifrar la clave guardada.
- `DATABASE_URL`: PostgreSQL/Neon recomendado para persistencia compartida. Sin ella se usa archivo local; monta un volumen persistente y define `PUNTIA_DATA_DIR`.

Después del despliegue abre `/admin`, inicia sesión, guarda la clave y pulsa **Probar conexión**. No pegues claves en el repositorio ni en el chat.

## Biblioteca de amigurumi

La interfaz incorpora una biblioteca con:
- 50 referencias de personajes y sus páginas de consulta externas (no son patrones descargados).
- 3 patrones originales en texto: Fantasmita Kawaii, Robotito Cobre y Mago de las Estrellas. Se muestran como pendientes de validación matemática y prueba tejida.
- 10 hojas de un cuaderno manuscrito registradas como material pendiente de transcripción. Las fotografías originales no se publican dentro de la app en esta versión; las instrucciones no legibles no se reconstruyen ni se inventan.

La biblioteca permite buscar, filtrar por tipo, abrir instrucciones originales y copiar el texto. Las referencias de terceros requieren revisión individual de licencias antes de adaptación, almacenamiento o redistribución. El catálogo se comprime como texto Base64/Gzip para mantener ligera la descarga y se valida mediante tests/amigurumi-library.test.cjs.
