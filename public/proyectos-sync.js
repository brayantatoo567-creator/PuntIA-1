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
  function state(message){const el=document.getElementById('puntia-project-sync-state');if(el)el.textContent=message;}
  function mount() {
    const card=document.getElementById('projects');
    if(!card||document.getElementById('puntia-cloud-projects')) return;
    const box=document.createElement('div');
    box.id='puntia-cloud-projects';
    box.style.cssText='margin-top:16px;padding:14px;border:1px solid #eadde3;border-radius:14px;background:#fffdfb;color:#302832';
    box.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>Mis proyectos guardados</b><small id="puntia-project-sync-state">Conectando…</small></div><div id="puntia-cloud-project-list" style="display:grid;gap:10px;margin-top:10px"></div><small style="display:block;margin-top:8px;color:#777">Se guardan en la nube vinculados a esta sesión del navegador. Para recuperar proyectos en otro dispositivo hace falta iniciar sesión con una cuenta; esa función todavía no está activada.</small>';
    card.appendChild(box);
  }
  function render() {
    const list=document.getElementById('puntia-cloud-project-list');
    if(!list)return;
    list.innerHTML=remote.length?remote.map((p,i)=>'<section data-project-index="'+i+'" style="padding:11px;border:1px solid #eee3e8;border-radius:10px;background:white"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><div><b>'+esc(p.name)+'</b><div style="font-size:12px;color:#777">'+esc(p.status==='completed'?'Completado':p.status==='paused'?'En pausa':p.status==='not_started'?'Sin iniciar':'En progreso')+' · '+Number(p.progress||0)+'%</div></div><button type="button" data-project-open="'+i+'" style="border:0;border-radius:8px;padding:7px 10px;background:#f8e8ef;color:#8d3157;font-weight:700">Abrir / editar</button></div>'+(p.description?'<div style="font-size:12px;color:#777;margin-top:5px">'+esc(p.description)+'</div>':'')+'<small style="display:block;color:#888;margin-top:5px">Actualizado: '+new Date(p.updatedAt).toLocaleDateString('es-MX')+'</small><div data-project-editor="'+i+'" hidden style="margin-top:10px;border-top:1px solid #eee;padding-top:10px"><label style="display:block;font-size:12px;font-weight:700;margin:6px 0">Patrón completo</label><textarea data-field="pattern" rows="8" maxlength="30000" style="width:100%;box-sizing:border-box;padding:9px;border:1px solid #ddd;border-radius:8px;font:12px/1.5 monospace">'+esc(p.pattern||'')+'</textarea><label style="display:block;font-size:12px;font-weight:700;margin:8px 0 4px">Notas y modificaciones</label><textarea data-field="notes" rows="3" maxlength="5000" style="width:100%;box-sizing:border-box;padding:9px;border:1px solid #ddd;border-radius:8px">'+esc(p.notes||'')+'</textarea><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><label style="font-size:12px">Avance % <input data-field="progress" type="number" min="0" max="100" value="'+Number(p.progress||0)+'" style="width:65px;padding:6px"></label><label style="font-size:12px">Estado <select data-field="status" style="padding:6px"><option value="not_started" '+(p.status==='not_started'?'selected':'')+'>Sin iniciar</option><option value="in_progress" '+(!p.status||p.status==='in_progress'?'selected':'')+'>En progreso</option><option value="paused" '+(p.status==='paused'?'selected':'')+'>En pausa</option><option value="completed" '+(p.status==='completed'?'selected':'')+'>Completado</option></select></label></div><button type="button" data-project-save="'+i+'" style="margin-top:9px;border:0;border-radius:8px;padding:9px 13px;background:#8d3157;color:white;font-weight:700">Guardar cambios</button><small data-project-message="'+i+'" style="display:block;margin-top:6px;color:#777"></small></div></section>').join(''):'<p style="font-size:13px;color:#777;margin:0">Aún no hay proyectos guardados.</p>';
  }
  function readLocalDetails(){try{const value=JSON.parse(localStorage.getItem('puntia_project_details')||'[]');return Array.isArray(value)?value:[];}catch{return [];}}
  function writeLocalDetails(items){localStorage.setItem('puntia_project_details',JSON.stringify(items.slice(0,100)));}
  function saveLocalDetails(project){
    const items=readLocalDetails(),key=String(project.name||'').toLocaleLowerCase(),index=items.findIndex(x=>String(x.name||'').toLocaleLowerCase()===key);
    const item={...project,syncPending:true,localUpdatedAt:new Date().toISOString()};
    if(index>=0)items[index]=item;else items.unshift(item);
    writeLocalDetails(items);
  }
  async function load() {
    mount();
    try {
      const userId=getUserId();
      if(!userId) throw new Error('No se encontró la sesión.');
      let data=await request(API+'/'+encodeURIComponent(userId));
      remote=data.projects||[];
      const local=JSON.parse(localStorage.getItem('puntia_projects')||'[]');
      const names=[...new Set(local.map(x=>String(typeof x==='string'?x:x?.name||'').trim()).filter(Boolean))].slice(0,10);
      for(const name of names) {
        if(!remote.some(p=>p.name.toLocaleLowerCase()===name.toLocaleLowerCase())) {
          const saved=await request(API,{method:'POST',body:JSON.stringify({userId,name})});
          remote.unshift(saved.project);
        }
      }
      for(const project of readLocalDetails().filter(x=>x.syncPending)) {
        const saved=await request(API,{method:'POST',body:JSON.stringify({userId,...project})});
        const i=remote.findIndex(p=>p.name.toLocaleLowerCase()===saved.project.name.toLocaleLowerCase());
        if(i>=0)remote[i]=saved.project;else remote.unshift(saved.project);
        project.syncPending=false;
      }
      writeLocalDetails(readLocalDetails().map(x=>({...x,syncPending:false})));
      data=await request(API+'/'+encodeURIComponent(userId));
      remote=data.projects||[];
      render();
      state('Nube conectada');
    } catch(error) { state('Sin sincronizar: '+error.message); }
  }
  async function saveProject(project) {
    saveLocalDetails(project);
    const userId=getUserId();
    if(!userId){state('Guardado en este dispositivo');throw new Error('No se encontró la sesión.');}
    try{
      const data=await request(API,{method:'POST',body:JSON.stringify({userId,...project})});
      const index=remote.findIndex(p=>p.name.toLocaleLowerCase()===data.project.name.toLocaleLowerCase());
      if(index>=0)remote[index]=data.project;else remote.unshift(data.project);
      remote=remote.slice(0,100);
      const items=readLocalDetails().map(x=>String(x.name).toLocaleLowerCase()===data.project.name.toLocaleLowerCase()?{...x,syncPending:false}:x);
      writeLocalDetails(items);
      render();
      state('Guardado en la nube');
      return data.project;
    }catch(error){state('Guardado en este dispositivo; nube pendiente');throw error;}
  }
  window.PuntIAProjectSync={save:saveProject,reload:load};
  window.addEventListener('puntia:save-project',async event=>{
    try{await saveProject(event.detail||{});}
    catch(error){state('Guardado local; nube pendiente');console.warn('PuntIA project sync:',error.message);}
  });
  document.addEventListener('click',async event=>{
    const open=event.target.closest('[data-project-open]');
    if(open){const i=Number(open.dataset.projectOpen),editor=document.querySelector('[data-project-editor="'+i+'"]');if(editor)editor.hidden=!editor.hidden;return;}
    const save=event.target.closest('[data-project-save]');
    if(!save)return;
    const i=Number(save.dataset.projectSave),section=save.closest('[data-project-index]'),p=remote[i];
    if(!p||!section)return;
    const value=field=>section.querySelector('[data-field="'+field+'"]')?.value??'';
    const message=section.querySelector('[data-project-message="'+i+'"]');
    save.disabled=true;save.textContent='Guardando…';
    try{
      await saveProject({...p,pattern:value('pattern'),notes:value('notes'),progress:Number(value('progress')),status:value('status')});
      if(message)message.textContent='Cambios guardados correctamente.';
    }catch(error){if(message)message.textContent='No se guardó: '+error.message;}
    finally{save.disabled=false;save.textContent='Guardar cambios';}
  });
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load,{once:true});else load();
})();
