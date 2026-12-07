'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {buildPatternPrompt,buildPatternRepairPrompt,isPatternApproved}=require('../pattern-generation.cjs');
const {validatePattern}=require('../pattern-validator.cjs');

test('pattern prompt requires a round format the production auditor can parse',()=>{
  const prompt=buildPatternPrompt({name:'Conejo',level:'Principiante',height:'12 cm',style:'minimalista'});
  assert.match(prompt,/Vuelta N:/);
  assert.match(prompt,/pb, aum y dis/);
  assert.match(prompt,/consumir exactamente el total/);
  assert.match(prompt,/Conejo/);
});
test('Panda acceptance details are included without changing the shared prompt contract',()=>{
  const prompt=buildPatternPrompt({name:'Panda Hamburguesero',level:'Intermedio',height:'19 cm',style:'piezas cosidas',caseSpec:'CASO PUNTIA-PANDA-001'});
  assert.match(prompt,/CASO PUNTIA-PANDA-001/);
  assert.match(prompt,/19 cm/);
});
test('pattern approval requires every recognized round to be valid',()=>{
  assert.equal(isPatternApproved({checkedRounds:3,validRounds:3,invalidRounds:0,unverifiedRounds:0}),true);
  assert.equal(isPatternApproved({checkedRounds:0,validRounds:0,invalidRounds:0,unverifiedRounds:0}),false);
  assert.equal(isPatternApproved({checkedRounds:3,validRounds:2,invalidRounds:1,unverifiedRounds:0}),false);
  assert.equal(isPatternApproved({checkedRounds:3,validRounds:2,invalidRounds:0,unverifiedRounds:1}),false);
});
test('repair prompt includes exact audit failures and preserves the original pattern',()=>{
  const prompt=buildPatternRepairPrompt({name:'Osito',pattern:'Vuelta 1: 6 pb (6)',validation:{results:[{line:'Vuelta 2: 6 aum (13)',status:'invalid',reason:'El total correcto es 12.'}]}});
  assert.match(prompt,/El total correcto es 12/);
  assert.match(prompt,/Vuelta 1: 6 pb \(6\)/);
  assert.match(prompt,/No elimines piezas/);
});


test('pattern validator accepts magic-ring foundation note without treating it as stitch notation',()=>{
  const result=validatePattern([
    'PIEZA: Cabeza',
    'Vuelta 1: 6 pb en AM (6)',
    'Vuelta 2: 6 aum (12)',
    'Vuelta 3: (1 pb, 1 aum) x 6 (18)'
  ].join('\\n'));
  assert.equal(result.checkedRounds,3);
  assert.equal(result.validRounds,3);
  assert.equal(result.invalidRounds,0);
  assert.equal(result.unverifiedRounds,0);
});

test('pattern validation resets continuity at each independent piece',()=>{
  const result=validatePattern([
    'PIEZA: Cabeza',
    'Vuelta 1: 6 pb (6)',
    'Vuelta 2: 6 aum (12)',
    'PIEZA: Orejas',
    'Vuelta 1: 6 pb (6)',
    'Vuelta 2: 6 aum (12)'
  ].join('\n'));
  assert.equal(result.checkedRounds,4);
  assert.equal(result.validRounds,4);
  assert.equal(result.invalidRounds,0);
  assert.equal(result.unverifiedRounds,0);
});
test('pattern validation still rejects a broken round sequence inside one piece',()=>{
  const result=validatePattern([
    'PIEZA: Cabeza',
    'Vuelta 1: 6 pb (6)',
    'Vuelta 2: 6 aum (12)',
    'Vuelta 3: 6 pb (6)'
  ].join('\n'));
  assert.equal(result.invalidRounds,1);
  assert.match(result.results[2].reason,/consume 6 puntos/);
});

test('pattern validator accepts Markdown bullets and bold round labels but ignores assembly steps',()=>{
  const result=validatePattern([
    'PIEZA: Cabeza',
    '- Vuelta 1: 6 pb (6)',
    '**Vuelta 2: 6 aum (12)**',
    'Vuelta 3: (1 pb, 1 aum) x 6 (18)',
    'MONTAJE:',
    '1. Rellena el cuerpo y la cabeza con relleno.',
    '2. Cose la cabeza al cuerpo.'
  ].join('\n'));
  assert.equal(result.checkedRounds,3);
  assert.equal(result.validRounds,3);
  assert.equal(result.invalidRounds,0);
  assert.equal(result.unverifiedRounds,0);
});
test('compact numeric colon labels are accepted, but numbered assembly sentences are ignored',()=>{
  const result=validatePattern([
    '1: 6 pb (6)',
    '2: 6 aum (12)',
    '1. Rellena la pieza con fibra.'
  ].join('\n'));
  assert.equal(result.checkedRounds,2);
  assert.equal(result.validRounds,2);
  assert.equal(result.unverifiedRounds,0);
});

test('pattern validator ignores color-change notes when counting stitches',()=>{
  const {calculateRound}=require('../pattern-validator.cjs');
  const result=calculateRound('Vuelta 4: 6 pb, cambiar a color rosa, 6 pb (12)');
  assert.equal(result.status,'valid');
  assert.equal(result.consumed,12);
  assert.equal(result.produced,12);
});
test('pattern repair prompt instructs a second full arithmetic review',()=>{
  const prompt=buildPatternRepairPrompt({name:'Conejito',pattern:'PIEZA: Cuerpo\\nVuelta 1: 6 pb (6)',validation:{results:[{line:'Vuelta 2: (1 pb, 1 dis) x 6 (6)',status:'invalid',reason:'La vuelta consume 18 puntos, pero la vuelta anterior terminó con 12.'}]}});
  assert.match(prompt,/Corrige todos los errores detectados/);
  assert.match(prompt,/continuidad entre vueltas/);
});

test('manual maestro knowledge is selected locally and adds no external lookup step',()=>{
  const {getCrochetKnowledgeContext}=require('../crochet-knowledge.cjs');
  const head=getCrochetKnowledgeContext('Diseña una cabeza esférica y evita hexágonos');
  assert.match(head,/GEOMETRÍA/);
  assert.match(head,/24 pb/);
  const limbs=getCrochetKnowledgeContext('Necesito brazos y manos con pulgar');
  assert.match(limbs,/BRAZOS Y MANOS/);
  assert.match(limbs,/punto puff/);
});
test('pattern prompt injects relevant manual knowledge into generation context',()=>{
  const prompt=buildPatternPrompt({name:'Conejo',level:'Intermedio',height:'15 cm',style:'cabeza esférica, brazos articulados'});
  assert.match(prompt,/BASE TÉCNICA LOCAL DEL MANUAL MAESTRO/);
  assert.match(prompt,/GEOMETRÍA/);
  assert.match(prompt,/ARTICULACIONES/);
});
