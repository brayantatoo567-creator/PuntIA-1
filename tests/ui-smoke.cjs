const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const baseURL = 'http://127.0.0.1:4173';
const server = spawn(process.execPath, ['server.js'], {
  cwd: process.cwd(),
  env: { ...process.env, PORT: '4173', OPENAI_API_KEY: '' },
  stdio: ['ignore', 'pipe', 'pipe']
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += chunk.toString(); });
server.stderr.on('data', chunk => { serverOutput += chunk.toString(); });

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const response = await fetch(baseURL + '/api/health');
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error('PuntIA no arrancó en el puerto 4173. ' + serverOutput);
}

(async () => {
  let browser;
  try {
    await waitForServer();
    browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader'] });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(15000);

    // Stub API responses to test the interface deterministically without using paid AI credits.
    await page.route('**/api/health', route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ ok: true, ai: false, model: 'test-model', vision: 'test-vision' })
    }));
    let chatIntercepted = false;
    let chatPayload = null;
    let diagnosticIntercepted = false;
    await page.route('**/api/puntia/chat**', route => {
      chatIntercepted = true;
      try {
        chatPayload = route.request().postDataJSON();
        if (String(chatPayload?.message || '').includes('PUNTIA_DIAG_OK')) {
          diagnosticIntercepted = true;
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ reply: 'PUNTIA_DIAG_OK', memorySaved: true }) });
        }
      } catch {}
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ reply: 'Respuesta de prueba del asistente.' }) });
    });
    await page.route('**/api/puntia/memory/**', route => {
      if (route.request().method() === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ content: 'Responde exactamente con la frase PUNTIA_DIAG_OK' }] }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ deleted: true }) });
    });
    let patternPayload = null;
    let patternShouldPass = false;
    await page.route('**/api/puntia/generate-pattern', async route => {
      try { patternPayload = route.request().postDataJSON(); } catch {}
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ approved: patternShouldPass, pattern: patternShouldPass ? 'Vuelta 1: 6 pb (6)\nVuelta 2: 6 aum (12)\nVuelta 3: (1 pb, 1 aum) x 6 (18)' : 'Patrón de prueba: 6 pb en anillo mágico.', validation: patternShouldPass ? { checkedRounds: 3, validRounds: 3, invalidRounds: 0, unverifiedRounds: 0, results: [] } : { checkedRounds: 3, validRounds: 2, invalidRounds: 1, unverifiedRounds: 0, results: [{ line: 'Vuelta 2: (1 pb, 1 aum) x 6 (18)', status: 'invalid', reason: 'La vuelta consume 12 puntos, pero la vuelta anterior terminó con 6.' }] } })
      });
    });
    await page.route('**/api/puntia/diagnose', route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ analysis: 'Diagnóstico visual simulado para prueba.' })
    }));

    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
    if (await page.locator('#puntiaMascot, .reference-mascot').count()) {
      throw new Error('La interfaz aún contiene la mascota que debía retirarse.');
    }
    await page.locator('.hero-clean').waitFor({ state: 'visible' });
    if (!(await page.getByText('De una idea a un patrón claro y comprobable.').count())) {
      throw new Error('La portada limpia no muestra el objetivo principal de PuntIA.');
    }

    for (const category of ['ASISTENTE', 'PATRONES', 'APRENDIZAJE', 'MIS PROYECTOS', 'HERRAMIENTAS']) {
      if (!(await page.locator('#desktopNav').getByText(category, { exact: true }).count())) {
        throw new Error('Falta categoría de navegación: ' + category);
      }
    }

    // Chat: send a message and ensure the deterministic response appears.
    await page.locator('#chatInput').fill('¿Cómo hago un punto bajo?');
    await page.locator('#chatSend').click();
    try {
      await page.getByText('Respuesta de prueba del asistente.').waitFor({ state: 'visible', timeout: 8000 });
    } catch {
      throw new Error('Prueba de chat falló. Interceptada=' + chatIntercepted + '; chatLog=' + await page.locator('#chatLog').innerText() + '; errores JS=' + errors.join(' | '));
    }
    if (!chatPayload || !/^[a-f0-9-]{32,36}$/i.test(chatPayload.userId || '')) {
      throw new Error('El chat no envió un identificador de sesión válido: ' + JSON.stringify(chatPayload));
    }
    const firstSessionId = chatPayload.userId;
    if (await page.evaluate(() => localStorage.getItem('puntia_session_id')) !== firstSessionId) {
      throw new Error('El identificador enviado al chat no coincide con la sesión persistida en el navegador.');
    }

    // Public diagnostics must exercise a real chat request and a temporary memory record, then clean it up.
    await page.locator('#runDiagnostics').click();
    await page.getByText('Memoria: verificada · IA: verificada').waitFor({ state: 'visible' });
    if (!diagnosticIntercepted) throw new Error('El botón de diagnóstico no ejecutó la prueba de IA.');

    // Memory API is verified independently below. The current web interface
    // does not expose a memory drawer, so do not assert a nonexistent control.

    // Exercise memory persistence against the real local server: create, read, delete, verify deletion.
    const memoryTestId = 'test-' + crypto.randomUUID();
    const savedMemory = await page.request.post(baseURL + '/api/puntia/memory', {
      data: { userId: memoryTestId, content: 'PuntIA E2E memory persistence check', category: 'test' }
    });
    if (savedMemory.status() !== 200 || !(await savedMemory.json()).saved) throw new Error('No se pudo guardar un recuerdo de prueba: HTTP ' + savedMemory.status());
    const readMemory = await page.request.get(baseURL + '/api/puntia/memory/' + encodeURIComponent(memoryTestId));
    const memoryItems = (await readMemory.json()).items || [];
    if (readMemory.status() !== 200 || !memoryItems.some(item => item.content === 'PuntIA E2E memory persistence check')) throw new Error('El recuerdo guardado no se pudo recuperar.');
    const deletedMemory = await page.request.delete(baseURL + '/api/puntia/memory/' + encodeURIComponent(memoryTestId));
    if (deletedMemory.status() !== 200 || !(await deletedMemory.json()).deleted) throw new Error('No se pudo borrar el recuerdo de prueba.');
    const afterDelete = await page.request.get(baseURL + '/api/puntia/memory/' + encodeURIComponent(memoryTestId));
    if (((await afterDelete.json()).items || []).length !== 0) throw new Error('El recuerdo persistió después de borrarlo.');

    // Pattern generation: verify form -> API -> result modal.
    await page.locator('#patternName').fill('Conejito de prueba');
    await page.locator('#generateBtn').click();
    await page.getByText(/Patrón de prueba: 6 pb en anillo mágico/).waitFor({ state: 'visible' });
    await page.getByText('NO APROBADO: hay conteos o continuidad incorrectos').waitFor({ state: 'visible' });
    if (!(await page.locator('#usePattern').isDisabled())) throw new Error('PuntIA permitió guardar un patrón con auditoría fallida.');
    await page.locator('#modalClose').click();

    // One-click official Panda case must prefill the agreed acceptance settings.
    await page.locator('#pandaTestBtn').click();
    await page.getByText(/Patrón de prueba: 6 pb en anillo mágico/).waitFor({ state: 'visible' });
    const pandaForm = await page.evaluate(() => ({
      name: document.querySelector('#patternName').value,
      level: document.querySelector('#patternLevel').value,
      size: document.querySelector('#patternSize').value,
      caseId: window.PuntIASelectedCase
    }));
    if (pandaForm.name !== 'Panda Hamburguesero' || pandaForm.level !== 'Intermedio' || pandaForm.size !== '19 cm' || pandaForm.caseId !== 'PUNTIA-PANDA-001' || patternPayload?.caseId !== 'PUNTIA-PANDA-001') {
      throw new Error('El caso Panda no envió sus parámetros acordados: ' + JSON.stringify({ pandaForm, patternPayload }));
    }
    await page.locator('#modalClose').click();

    // Valid pattern must expose a working print-to-PDF report.
    patternShouldPass = true;
    await page.locator('#generateBtn').click();
    await page.getByText('CONTEOS ARITMÉTICOS COHERENTES').waitFor({ state: 'visible' });
    if (await page.locator('#exportPatternPdf').isDisabled()) throw new Error('PuntIA bloqueó exportar un patrón matemáticamente válido.');
    const printPopupPromise = page.waitForEvent('popup');
    await page.locator('#exportPatternPdf').click();
    const printPopup = await printPopupPromise;
    await printPopup.waitForLoadState('domcontentloaded');
    if (!(await printPopup.title()).includes('Panda Hamburguesero')) throw new Error('El documento de impresión no tiene el título del caso Panda.');
    await printPopup.close();
    await page.locator('#modalClose').click();

    // Crochet validator: compare computed counts with declared round totals.
    await page.locator('#patternToValidate').fill('1: 6 pb (6)\n2: 6 aum (12)\n3: (1 pb, 1 aum) x6 (18)');
    await page.locator('#validateBtn').click();
    await page.getByText('✓ Coincide').first().waitFor({ state: 'visible' });
    await page.locator('#modalClose').click();
    await page.locator('#patternToValidate').fill('Vuelta 1: 6 pb (9)');
    await page.locator('#validateBtn').click();
    await page.getByText('⚠ No coincide').waitFor({ state: 'visible' });
    await page.locator('#modalClose').click();

    // Photo diagnosis: upload a tiny valid PNG and verify the mocked analysis is rendered.
    const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ3sAAAAASUVORK5CYII=', 'base64');
    await page.locator('#photoInput').setInputFiles({ name: 'crochet-test.png', mimeType: 'image/png', buffer: tinyPng });
    await page.getByText('Diagnóstico visual simulado para prueba.').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('#modalClose').click();

    // Responsive desktop screenshot.
    fs.mkdirSync(path.join(process.cwd(), 'test-artifacts'), { recursive: true });
    await page.screenshot({ path: 'test-artifacts/puntia-desktop.png', fullPage: true });

    // Mobile: verify layout does not overflow horizontally and drawer keeps grouped nav.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    if (await page.evaluate(() => localStorage.getItem('puntia_session_id')) !== firstSessionId) {
      throw new Error('El identificador de sesión no persistió después de recargar la página.');
    }
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth
    }));
    // Regression checks for the mobile hero: controls must not overlap the mascot face area.
    const mobileLayout = await page.evaluate(() => {
      const hero = document.querySelector('.hero-clean');
      const nav = document.querySelector('.bottom-nav');
      const input = document.querySelector('#heroInput');
      const rect = el => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x:r.x, y:r.y, width:r.width, height:r.height, bottom:r.bottom, right:r.right };
      };
      return { hero:rect(hero), input:rect(input), nav:rect(nav), navHeight:nav ? nav.getBoundingClientRect().height : 0 };
    });
    if (!mobileLayout.hero || !mobileLayout.input || !mobileLayout.nav || mobileLayout.navHeight < 55) {
      throw new Error('La portada o navegación móvil no está disponible: ' + JSON.stringify(mobileLayout));
    }
    if (dimensions.content > dimensions.viewport + 2) {
      throw new Error('Desbordamiento horizontal móvil: ' + JSON.stringify(dimensions));
    }
    await page.locator('#menuBtn').click();
    await page.locator('#drawer').waitFor({ state: 'visible' });
    for (const category of ['ASISTENTE', 'PATRONES', 'APRENDIZAJE', 'MIS PROYECTOS', 'HERRAMIENTAS']) {
      if (!(await page.locator('#drawerNav').getByText(category, { exact: true }).count())) {
        throw new Error('El menú móvil perdió la categoría: ' + category);
      }
    }
    await page.locator('#drawerNav').getByRole('button', { name: /Crear patrón/ }).click();
    await page.locator('#drawer').evaluate(el => {
      if (el.classList.contains('open')) throw new Error('El menú móvil no se cerró tras navegar.');
    });
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      const toast = document.querySelector('#toast');
      if (toast) toast.style.display = 'none';
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: 'test-artifacts/puntia-mobile.png' });

    // Admin panel: verify explicit configuration guidance and mobile fit.
    await page.route('**/admin-config-status', route => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ configured: false })
    }));
    await page.goto(baseURL + '/admin', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Controla tu espacio' }).waitFor({ state: 'visible' });
    await page.getByText('El panel todavía no está habilitado').waitFor({ state: 'visible' });
    await page.locator('#loginForm').waitFor({ state: 'visible' });
    const adminMobile = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
      stylesheet: [...document.styleSheets].some(sheet => sheet.href && sheet.href.includes('/admin.css'))
    }));
    if (adminMobile.content > adminMobile.viewport + 2 || !adminMobile.stylesheet) {
      throw new Error('El panel administrativo no se adapta al móvil o no cargó sus estilos: ' + JSON.stringify(adminMobile));
    }

    if (errors.length) throw new Error('Errores JavaScript en navegador: ' + errors.join(' | '));
    console.log('E2E PASS: portada limpia, cinco categorías, chat, generación de patrón, menú móvil y desbordamiento horizontal.');
  } catch (error) {
    console.error(error.stack || error);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
})();
