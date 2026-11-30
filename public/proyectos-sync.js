(() => {
  'use strict';
  const API='/api/puntia/projects';
  const getUserId=()=>typeof getPuntiaSessionId==='function'?getPuntiaSessionId():'';
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let remote=[];
  async function request(url,options={}) {
    const response=await fetch(url,{...options,headers:{'Content-Type':'application/json',...(options.headers||{})},cache:'no-store'});
    const data=await response.json().catch(()=>({}));
    if(!response.ok) throw new Error(data.error||'No se pudo sincronizar.');
    return data;
  }
  function mount() {
    const card=document.getElementById('projects');
    if(!card||document.getElementById('puntia-cloud-projects')) return;
    const box=document.createElement('div');
    box.id='puntia-cloud-projects';
    box.style.cssText='margin-top:16px;padding:14px;border:1px solid #eadde3;border-radius:14px;background:#fffdfb';
    box.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>Mis proyectos sincronizados</b><small id="puntia-project-sync-state">Conectando…</small></div><div id="puntia-cloud-project-list" style="display:grid;gap:8px;margin-top:10px"></div><small style="display:block;margin-top:8px;color:#777">Se guardan en tu cuenta de sesión y se recuperan al abrir PuntIA en otro dispositivo con la misma sesión.</small>';
    card.appendChild(box);
  }
  function render() {
    const list=document.getElementById('puntia-cloud-project-list');
    if(!list)return;
    list.innerHTML=remote.length?remote.map(p=>'<div style="padding:10px;border:1px solid #eee3e8;border-radius:10px"><b>'+esc(p.name)+'</b>'+(p.description?'<div style="font-size:12px;color:#777">'+esc(p.description)+'</div>':'')+'<small style="display:block;color:#888;margin-top:4px">Guardado en la nube · '+new Date(p.updatedAt).toLocaleDateString('es-MX')+'</small></div>').join(''):'<p style="font-size:13px;color:#777;margin:0">Aún no hay proyectos sincronizados.</p>';
  }
  async function load() {
    mount();
    try {
      const userId=getUserId();
      if(!userId) throw new Error('No se encontró la sesión.');
      const local=JSON.parse(localStorage.getItem('puntia_projects')||'[]');
      for(const name of [...new Set(local.map(x=>String(x||'').trim()).filter(Boolean))].slice(0,10)) {
        await request(API,{method:'POST',body:JSON.stringify({userId,name})});
      }
      const data=await request(API+'/'+encodeURIComponent(userId));
      remote=data.projects||[];
      render();
      const state=document.getElementById('puntia-project-sync-state');
      if(state)state.textContent='Sincronización activa';
    } catch(error) {
      const state=document.getElementById('puntia-project-sync-state');
      if(state)state.textContent='Sin sincronizar: '+error.message;
    }
  }
  async function syncLatest() {
    try {
      const userId=getUserId();
      const names=JSON.parse(localStorage.getItem('puntia_projects')||'[]');
      const name=String(names[0]||'').trim();
      if(!name||!userId)return;
      await request(API,{method:'POST',body:JSON.stringify({userId,name})});
      const data=await request(API+'/'+encodeURIComponent(userId));
      remote=data.projects||[];
      render();
      const state=document.getElementById('puntia-project-sync-state');
      if(state)state.textContent='Sincronización activa';
    } catch(error) {
      const state=document.getElementById('puntia-project-sync-state');
      if(state)state.textContent='Guardado local; nube pendiente';
      console.warn('PuntIA project sync:',error.message);
    }
  }
  document.addEventListener('click',event=>{
    const target=event.target.closest('#saveProject,#newProject,#usePattern');
    if(target)setTimeout(syncLatest,50);
  });
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load,{once:true});else load();
})();
