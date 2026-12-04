'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {generate,validateProject,viewerFor}=require('../backend/universal-integration.cjs');
const spec={title:'Panda de prueba',components:[{id:'cuerpo',name:'Cuerpo',shape:'sphere',quantity:1,dimensions:{diameterCm:5,heightCm:5},stuffing:true,color:'#ffffff'},{id:'orejas',name:'Orejas',shape:'disc',quantity:2,dimensions:{diameterCm:1},color:'#111111'}],relations:[{from:'orejas',to:'cuerpo',type:'above'}]};
test('genera piezas, valida y produce modelo 3D',async()=>{const r=await generate({idea:'panda',responseText:async()=>JSON.stringify(spec)});assert.equal(r.publishable,true);assert.equal(r.project.components.length,2);assert.equal(r.viewer.components[1].positions.length,2);assert.equal(r.validation.approved,true);});
test('bloquea relaciones a piezas inexistentes',()=>{const p={components:[{id:'a',crochetPattern:{rounds:[{number:1,start:0,end:6,ops:[]}]}}],relations:[{from:'x',to:'a'}]};assert.equal(validateProject(p).approved,false);});
test('modelo 3D refleja cantidades',()=>{const v=viewerFor({title:'x',components:[{id:'a',name:'A',shape:'disc',quantity:3,dimensions:{diameterCm:2}}],relations:[]});assert.equal(v.components[0].positions.length,3);});

test('cilindros y tubos amplían su base circular antes de tejer recto',async()=>{const cylinder={title:'Vaso tejido',components:[{id:'cuerpo',name:'Cuerpo',shape:'cylinder',quantity:1,dimensions:{diameterCm:4,heightCm:5},stuffing:false}],relations:[]};const result=await generate({idea:'vaso',responseText:async()=>JSON.stringify(cylinder)});const rounds=result.project.components[0].crochetPattern.rounds;assert.equal(result.publishable,true);assert.ok(rounds[1].end>rounds[0].end);assert.ok(rounds.some(r=>r.start===r.end));});
