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
