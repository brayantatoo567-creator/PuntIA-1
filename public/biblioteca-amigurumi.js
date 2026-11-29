(() => {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const style = document.createElement('style');
  style.textContent = ".amlib{padding:18px 0 80px}.amlib-head{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}.amlib-head h2{margin:0;color:#a83f70}.amlib-sub{color:#716b72;font-size:13px}.amlib-tools{display:flex;gap:8px;flex-wrap:wrap;margin:16px 0}.amlib-tools input{min-width:220px;flex:1;padding:11px 14px;border:1px solid #e4d6dc;border-radius:12px;background:#fff}.amlib-tools button,.amlib-action{border:1px solid #ead5de;background:#fff;border-radius:12px;padding:9px 13px;font-weight:800;color:#78445c}.amlib-tools button.active{background:#e94f88;color:#fff;border-color:#e94f88}.amlib-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(245px,1fr));gap:12px}.amlib-card{background:#fffdf9;border:1px solid #eadfe3;border-radius:15px;padding:15px;box-shadow:0 5px 18px #3d253d0d;min-width:0}.amlib-card h3{font-size:16px;margin:0 0 7px}.amlib-meta{font-size:12px;color:#77717a;margin-bottom:10px}.amlib-status{display:inline-block;border-radius:30px;padding:4px 8px;background:#f5e9ed;color:#8a4d68;font-size:10px;font-weight:900;margin:4px 0 9px}.amlib-card details{margin-top:9px}.amlib-card summary{cursor:pointer;color:#b44272;font-weight:800;font-size:12px}.amlib-text{white-space:pre-wrap;font:13px/1.6 ui-monospace,monospace;background:#faf5f5;border-radius:9px;padding:12px;margin-top:9px;max-height:430px;overflow:auto}.amlib-link{color:#9a3c68;font-weight:800}.amlib-notice{background:#fff4e8;border:1px solid #f0d5b4;border-radius:13px;padding:13px;font-size:12px;line-height:1.5;margin:14px 0}.amlib-empty{padding:30px;text-align:center;color:#777}.amlib-count{font-size:12px;color:#777;margin:8px 0 14px}.amlib-card .amlib-action{display:inline-block;margin-top:9px;text-decoration:none}.amlib-card .amlib-action:disabled{opacity:.5}@media(max-width:650px){.amlib{padding:12px 0 100px}.amlib-grid{grid-template-columns:1fr}.amlib-tools input{min-width:100%}}";
  document.head.appendChild(style);
  async function loadCatalog() {
    const response = await fetch('/biblioteca-amigurumi.json.gz.b64', {cache:'no-cache'});
    if (!response.ok) throw new Error('No se pudo cargar el catálogo (' + response.status + ').');
    const encoded = (await response.text()).trim();
    const binary = atob(encoded);
    const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
    if (!('DecompressionStream' in window)) throw new Error('Este navegador no admite la apertura del catálogo comprimido. Actualiza Chrome.');
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const catalog = JSON.parse(await new Response(stream).text());
    const extraResponse = await fetch('/cuaderno-patrones-adicionales.json', {cache:'no-cache'});
    if (!extraResponse.ok) throw new Error('No se pudo cargar el segundo lote del cuaderno (' + extraResponse.status + ').');
    const extra = await extraResponse.json();
    catalog.notebookBatch.pages.push(...extra.pages);
    return catalog;
  }
  function addLibraryPage(data) {
    const nav = document.getElementById('desktopNav');
    if (nav && !nav.querySelector('[data-section="amigurumi-library"]')) {
      const button = document.createElement('button');
      button.dataset.section = 'amigurumi-library';
      button.innerHTML = '<i>🧶</i>Biblioteca amigurumi';
      nav.appendChild(button);
    }
    const bottom = document.querySelector('.bottom-nav');
    if (bottom && !bottom.querySelector('[data-section="amigurumi-library"]')) {
      const button = document.createElement('button');
      button.dataset.section = 'amigurumi-library';
      button.innerHTML = '📚<br>Biblioteca';
      bottom.appendChild(button);
    }
    const main = document.querySelector('main');
    if (!main || document.getElementById('amigurumi-library')) return;
    const section = document.createElement('section');
    section.id = 'amigurumi-library';
    section.className = 'amlib';
    section.innerHTML = '<div class="amlib-head"><div><h2>Biblioteca de amigurumi</h2><div class="amlib-sub">Patrones originales, referencias externas y material de tu cuaderno.</div></div><div class="amlib-sub">PuntIA · Biblioteca v1</div></div>' +
      '<div class="amlib-notice"><b>Uso responsable:</b> los 50 personajes son referencias con enlaces a páginas externas, no patrones descargados. Revisa las licencias antes de copiar, adaptar o redistribuir obras de terceros. Los 3 patrones originales están disponibles en texto, pero siguen pendientes de validación matemática y prueba tejida. Las 10 hojas manuscritas están registradas como fuentes pendientes de transcripción: no se han completado las instrucciones ilegibles.</div>' +
      '<div class="amlib-tools"><input id="amlib-search" type="search" placeholder="Buscar personaje, patrón, categoría o fuente…"><button class="active" data-filter="all">Todo</button><button data-filter="original">Originales</button><button data-filter="reference">Referencias</button><button data-filter="notebook_scan">Cuaderno</button></div><div class="amlib-count" id="amlib-count"></div><div class="amlib-grid" id="amlib-grid"></div>';
    main.appendChild(section);
    const all = [...data.originalPatterns, ...data.references, ...data.notebookBatch.pages];
    let filter = 'all';
    const render = () => {
      const query = document.getElementById('amlib-search').value.trim().toLocaleLowerCase('es');
      const items = all.filter(item => (filter === 'all' || item.kind === filter) &&
        [item.title,item.category,item.level,item.source,item.note,item.sourcePage,item.status].join(' ').toLocaleLowerCase('es').includes(query));
      document.getElementById('amlib-count').textContent = items.length + ' resultados · ' + data.originalPatterns.length + ' patrones originales · ' + data.references.length + ' referencias · ' + data.notebookBatch.pages.length + ' hojas manuscritas';
      const grid = document.getElementById('amlib-grid');
      grid.innerHTML = items.map(item => {
        const isOriginal = item.kind === 'original';
        const isReference = item.kind === 'reference';
        const status = isOriginal ? 'Pendiente de validación' : isReference ? 'Referencia externa · licencia por revisar' : item.status === 'transcripcion_parcial' ? 'Transcripción parcial · cotejo pendiente' : item.status === 'pendiente_identificacion' ? 'Pendiente de identificar' : 'Pendiente de transcripción';
        let detail = '';
        if (isOriginal) detail = '<details><summary>Abrir instrucciones del patrón</summary><div class="amlib-text">' + esc(item.text) + '</div><button class="amlib-action" type="button" data-copy="' + esc(item.id) + '">Copiar instrucciones</button></details>';
        if (isReference) detail = '<a class="amlib-action amlib-link" href="' + esc(item.url) + '" target="_blank" rel="noopener noreferrer">Consultar fuente: ' + esc(item.source) + ' ↗</a><div class="amlib-meta">' + esc(item.linkType || 'Consulta externa') + '</div>';
        if (!isOriginal && !isReference) detail = '<div class="amlib-meta">' + esc(item.note) + '</div>' + (item.sourcePage ? '<div class="amlib-meta">Hoja fuente: ' + esc(item.sourcePage) + '</div>' : '');
        return '<article class="amlib-card"><h3>' + esc(item.title) + '</h3><div class="amlib-meta">' + esc(item.category || item.level || (isReference ? '' : 'Fuente manuscrita')) + (item.level && item.category ? ' · ' + esc(item.level) : '') + '</div><span class="amlib-status">' + status + '</span>' + detail + '</article>';
      }).join('') || '<div class="amlib-empty">No hay resultados con esa búsqueda.</div>';
    };
    section.querySelector('#amlib-search').addEventListener('input', render);
    section.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
      filter = button.dataset.filter;
      section.querySelectorAll('[data-filter]').forEach(b => b.classList.toggle('active', b === button));
      render();
    }));
    section.addEventListener('click', async event => {
      const button = event.target.closest('[data-copy]');
      if (!button) return;
      const item = data.originalPatterns.find(p => p.id === button.dataset.copy);
      if (!item) return;
      try {
        await navigator.clipboard.writeText(item.text);
        button.textContent = 'Copiado';
      } catch {
        const area = document.createElement('textarea');
        area.value = item.text; document.body.appendChild(area); area.select();
        document.execCommand('copy'); area.remove(); button.textContent = 'Copiado';
      }
    });
    render();
  }
  loadCatalog().then(addLibraryPage).catch(error => {
    console.error('Biblioteca amigurumi:', error);
    const main = document.querySelector('main');
    if (main && !document.getElementById('amigurumi-library-error')) {
      const box = document.createElement('p');
      box.id = 'amigurumi-library-error';
      box.className = 'amlib-notice';
      box.textContent = 'La biblioteca no pudo cargarse: ' + error.message;
      main.appendChild(box);
    }
  });
})();