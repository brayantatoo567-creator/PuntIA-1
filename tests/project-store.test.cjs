const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createProjectStore}=require('../project-store.cjs');

test('project store creates, lists and updates projects per user',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'puntia-projects-'));
 const store=createProjectStore({forceFile:true,file:path.join(dir,'projects.json')});
 await store.init();
 const first=await store.upsert('user-a',{name:'Osito',description:'Cabeza y cuerpo'});
 assert.equal(first.name,'Osito');
 assert.equal((await store.list('user-a')).length,1);
 const updated=await store.upsert('user-a',{name:'Osito',description:'Versión corregida'});
 assert.equal(updated.id,first.id);
 assert.equal((await store.list('user-a'))[0].description,'Versión corregida');
 assert.equal((await store.list('user-b')).length,0);
 fs.rmSync(dir,{recursive:true,force:true});
});

test('project store validates names and caps stored text',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'puntia-projects-'));
 const store=createProjectStore({forceFile:true,file:path.join(dir,'projects.json')});
 await store.init();
 await assert.rejects(()=>store.upsert('user-a',{name:'   '}),/necesita un nombre/);
 const item=await store.upsert('user-a',{name:'A'.repeat(200),description:'D'.repeat(700)});
 assert.equal(item.name.length,120);
 assert.equal(item.description.length,500);
 fs.rmSync(dir,{recursive:true,force:true});
});
test('project store persists complete pattern, notes and progress',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'puntia-projects-full-'));
 const store=createProjectStore({forceFile:true,file:path.join(dir,'projects.json')});
 await store.init();
 const project=await store.upsert('user-a',{
  name:'Panda',description:'Panda con uniforme',pattern:'V1: 6 pb (6)\\nV2: 6 aum (12)',
  level:'Intermedio',size:'19 cm',style:'Kawaii',notes:'Tejer gorra aparte',
  status:'paused',progress:45
 });
 assert.equal(project.pattern,'V1: 6 pb (6)\\nV2: 6 aum (12)');
 assert.equal(project.notes,'Tejer gorra aparte');
 assert.equal(project.progress,45);
 assert.equal(project.status,'paused');
 const [loaded]=await store.list('user-a');
 assert.equal(loaded.pattern,project.pattern);
 assert.equal(loaded.level,'Intermedio');
 assert.equal(loaded.size,'19 cm');
 assert.equal(loaded.style,'Kawaii');
 assert.equal(loaded.progress,45);
 const updated=await store.upsert('user-a',{...loaded,progress:100,status:'completed'});
 assert.equal(updated.progress,100);
 assert.equal(updated.status,'completed');
 assert.equal((await store.list('user-b')).length,0);
 fs.rmSync(dir,{recursive:true,force:true});
});

test('project store bounds pattern and notes and clamps progress',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'puntia-projects-bounds-'));
 const store=createProjectStore({forceFile:true,file:path.join(dir,'projects.json')});
 await store.init();
 const item=await store.upsert('user-a',{name:'Límites',pattern:'P'.repeat(40000),notes:'N'.repeat(6000),progress:140});
 assert.equal(item.pattern.length,30000);
 assert.equal(item.notes.length,5000);
 assert.equal(item.progress,100);
 fs.rmSync(dir,{recursive:true,force:true});
});
