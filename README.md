# PuntIA Web

PuntIA is a web application for crochet and amigurumi. The active product is web-only: browser interface, server API and optional PWA installation. Native Android packaging, Capacitor configuration and APK workflows are not part of this branch.

## Requirements

- Node.js 20 or newer.
- npm.
- OpenAI API key configured as a server-side secret for real chat, pattern generation and image diagnosis.
- PostgreSQL recommended for shared persistent data in production.

## Local installation

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and configure the server:

   ```env
   OPENAI_API_KEY=your_key
   OPENAI_MODEL=gpt-4o-mini
   OPENAI_VISION_MODEL=gpt-4o
   PORT=8080
   ```

3. Start PuntIA:

   ```bash
   npm start
   ```

4. Open `http://localhost:8080`.

Without `OPENAI_API_KEY`, the interface and health routes work, but AI routes return an explicit configuration-pending response. No API key is included in the client bundle or repository.

## Web features

- Crochet and amigurumi assistant.
- Pattern generation and mathematical validation.
- Visual diagnosis of uploaded images.
- Pattern library and project workspace.
- Administrative configuration and usage controls.
- Responsive mobile and desktop interface.
- Browser-installable PWA shell where supported.

The pattern validator checks recognized counts and arithmetic. It does not certify yarn tension, finished dimensions, physical shape or that a pattern has been tested by crocheting a sample.

## Tests

```bash
npm test
```

The CI workflow also runs syntax checks, browser smoke tests and API negative-path checks. Mocked tests do not prove that a live OpenAI key, production database or external service is correctly configured.

## Deployment

Deploy the Node.js server to Railway or another persistent Node.js host. Configure the following variables as hosting secrets:

- `OPENAI_API_KEY` — required for real AI features.
- `OPENAI_MODEL` — optional chat model.
- `OPENAI_VISION_MODEL` — optional vision model.
- `OPENAI_TIMEOUT_MS` — optional request timeout.
- `PUNTIA_DATA_DIR` — persistent data directory when using file-backed storage.
- `PUNTIA_ALLOWED_ORIGINS` — optional comma-separated list of trusted browser origins.
- `DIAGNOSTICS_TOKEN` — optional token for protected diagnostics.
- `DATABASE_URL` — recommended PostgreSQL connection string for shared persistence.

If `DATABASE_URL` is configured, memory data is stored in PostgreSQL. Without it, the app uses a JSON file under `PUNTIA_DATA_DIR` or `data/`; production hosting must mount persistent storage. The project names shown in the current browser library are local to that browser and are not yet synchronized between devices.

## Privacy and security

- Never put provider keys in HTML, JavaScript bundles, ZIP releases or source control.
- Use HTTPS for public deployments.
- Set an explicit origin allowlist for cross-origin access.
- Use a persistent database or volume before storing real user data.
- Configure administrator credentials and encryption keys as hosting secrets.
- Export and test restoration of backups before migrations.

## Release limitations

- Real OpenAI requests require a valid owner-provided key and available quota.
- Provider tests in CI are simulated.
- Browser-local project names are not cross-device synchronized.
- Physical crochet validation remains necessary for finished-size and tension claims.
- A passing test suite is not proof of production deployment or commercial readiness.

## Case Panda Hamburguesero

The repository includes the acceptance case `PUNTIA-PANDA-001` for a 19 cm target amigurumi, intermediate level and separately sewn pieces. Automated checks validate recognized arithmetic and round continuity. The target height and final fit still require a physical sample.

## Motor universal Crochet Pro

PuntIA integra el motor de diseño compuesto mediante un adaptador exclusivo del servidor. La ruta `POST /api/puntia/universal-design` envía la descripción al endpoint `/v1/ai/design/propose`, recibe el patrón estructurado, exige validación matemática y guarda el resultado como proyecto en el almacén de PuntIA. El navegador nunca recibe el token del motor.

Configura en el hosting, como secretos privados:

- `CROCHET_PRO_API_URL`: URL base HTTPS del servicio Crochet Pro Universal, sin credenciales ni query string.
- `CROCHET_PRO_ACCESS_TOKEN`: token Bearer privado que debe coincidir con `CROCHET_AI_ACCESS_TOKEN` del motor.
- `CROCHET_PRO_TIMEOUT_MS`: tiempo máximo de espera (10–120 segundos; predeterminado 90 segundos).

La integración requiere que el motor esté desplegado y accesible por HTTPS. Sin estas variables, PuntIA devuelve un error explícito y conserva su generador anterior. Los patrones quedan marcados como borrador y requieren revisión humana y tejido de muestra antes de anunciarse como físicamente probados.
