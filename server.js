const express=require('express');
const multer=require('multer');
const cors=require('cors');
const OpenAI=require('openai');
const path=require('path');
const { validatePattern } = require('./pattern-validator.cjs');
const { buildPatternPrompt, buildPatternRepairPrompt, isPatternApproved } = require('./pattern-generation.cjs');
const { createAdminIntegration } = require('./admin/integration');
const { createMemoryStore } = require('./memory-store.cjs');
const { createProjectStore } = require('./project-store.cjs');
const { createCrochetProClient } = require('./crochet-pro-client.cjs');
const app=express();
app.set('trust proxy',1);
const allowedOrigins=new Set([...String(process.env.PUNTIA_ALLOWED_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean),'https://localhost','capacitor://localhost','http://localhost']);
const { createCorsOptions } = require('./cors-policy.cjs');
app.use(cors(createCorsOptions(allowedOrigins)));
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:8*1024*1024},fileFilter:(req,file,cb)=>{if(!['image/jpeg','image/png','image/webp','image/gif'].includes(file.mimetype))return cb(new Error('Formato de imagen no admitido. Usa JPG, PNG, WEBP o GIF.'));cb(null,true);}});
app.use(express.json({limit:'2mb'}));
const adminIntegration=createAdminIntegration(express,__dirname);
app.use(adminIntegration.router);
app.use(express.static(path.join(__dirname,'public')));
let cachedClient=null,cachedApiKey=null;
async function getClient(){const apiKey=await adminIntegration.getApiKey()||process.env.OPENAI_API_KEY;if(!apiKey)return null;if(apiKey!==cachedApiKey){cachedApiKey=apiKey;cachedClient=new OpenAI({apiKey,timeout:Number(process.env.OPENAI_TIMEOUT_MS||45000),maxRetries:0});}return cachedClient;}
const TEXT_MODEL=process.env.OPENAI_MODEL||'gpt-4o-mini';
const VISION_MODEL=process.env.OPENAI_VISION_MODEL||'gpt-4o';
const SYSTEM=`Eres PuntIA, asistente experto en crochet y amigurumi. Responde en español claro. Ayuda con patrones, conteos, materiales, técnicas, corrección de errores y enseñanza. No inventes que una foto fue analizada si no la recibiste. Cuando generes patrones, usa abreviaturas comunes (AM, pb, aum, dis), vueltas numeradas y conteos finales.`;

// --- Persistent crochet projects ---

const projectStore = createProjectStore();
app.get('/api/puntia/projects/:userId', async (req,res) => {
  const userId=String(req.params.userId||'').trim();
  if(!validMemoryUserId(userId)) return res.status(404).json({error:'Proyectos no encontrados.'});
  try { res.set('Cache-Control','no-store').json({projects:await projectStore.list(userId)}); }
  catch(e) { console.error('PuntIA projects read failed:',e?.code||e?.name||'unknown'); res.status(503).json({error:'No se pudieron consultar los proyectos.'}); }
});
app.post('/api/puntia/projects', async (req,res) => {
  const userId=String(req.body?.userId||'').trim();
  if(!validMemoryUserId(userId)) return res.status(400).json({error:'Identificador de sesión no válido.'});
  const name=String(req.body?.name||'').trim().slice(0,120);
  if(!name) return res.status(400).json({error:'El proyecto necesita un nombre.'});
  if(String(req.body?.pattern||'').length>30000) return res.status(413).json({error:'El patrón supera el límite de 30,000 caracteres.'});
  if(String(req.body?.notes||'').length>5000) return res.status(413).json({error:'Las notas superan el límite de 5,000 caracteres.'});
  try {
    const project=await projectStore.upsert(userId,{
      name,description:req.body?.description,pattern:req.body?.pattern,level:req.body?.level,
      size:req.body?.size,style:req.body?.style,notes:req.body?.notes,status:req.body?.status,
      progress:req.body?.progress
    });
    res.status(200).json({saved:true,project});
  } catch(e) { console.error('PuntIA projects write failed:',e?.code||e?.name||'unknown'); res.status(503).json({error:'No se pudo guardar el proyecto.'}); }
});

app.get('/api/health',async(req,res)=>res.set('Cache-Control','no-store').json({ok:true,ai:Boolean(await getClient()),model:TEXT_MODEL,vision:VISION_MODEL,memoryStore:memoryStore.kind}));app.post('/api/diagnostics',async(req,res)=>{const diagnosticToken=process.env.DIAGNOSTICS_TOKEN;if(!diagnosticToken)return res.status(503).json({error:'Diagnóstico administrativo no habilitado.'});const auth=String(req.get('authorization')||'');if(auth!==`Bearer ${diagnosticToken}`)return res.status(401).json({error:'No autorizado.'});const result={memory:{ok:false,message:'No comprobada'},ai:{ok:false,message:'No comprobada'}};try{result.memory=await memoryStore.healthCheck();}catch(e){result.memory={ok:false,message:'No se pudo comprobar el almacenamiento de memoria'};console.error('PuntIA memory diagnostic failed:',e?.code||e?.name||'unknown')}try{const output=await responseText([{role:'user',content:'Responde exactamente: PUNTIA_OK'}]);result.ai={ok:output.includes('PUNTIA_OK'),message:output.includes('PUNTIA_OK')?'Llamada real a la IA verificada':'La IA respondió, pero no devolvió el texto de prueba esperado'};}catch(e){result.ai={ok:false,message:e?.status===400?'La API rechazó la solicitud (HTTP 400); revisa modelo y compatibilidad.':e?.status===401||e?.status===403?'La clave o sus permisos fueron rechazados.':e?.status===429?'Límite o cuota de IA alcanzado.':'La llamada real a la IA falló; revisa los registros del servidor.'};console.error('PuntIA AI diagnostic failed:',e?.status||e?.code||e?.name||'unknown')}res.json({ok:result.memory.ok&&result.ai.ok,...result});});
async function responseText(input,model=TEXT_MODEL){const client=await getClient();if(!client){const e=new Error('OPENAI_API_KEY no configurada');e.code='AI_NOT_CONFIGURED';throw e;}const r=await client.responses.create({model,input,instructions:SYSTEM});const output=String(r.output_text||'').trim();if(!output)throw new Error('La IA devolvió una respuesta vacía.');return output;}
function sendApiError(res,e,fallback){if(e?.code==='AI_NOT_CONFIGURED')return res.status(503).json({error:'La IA no está configurada en el servidor.'});const timedOut=e?.name==='APIConnectionTimeoutError'||e?.code==='ETIMEDOUT'||e?.code==='UND_ERR_CONNECT_TIMEOUT';console.error('PuntIA API error:',e?.status||e?.code||e?.name||'unknown');if(timedOut)return res.status(504).json({error:'La generación tardó demasiado. Inténtalo de nuevo; si se repite, revisa el modelo y la conexión del servidor.'});if(e?.status===429)return res.status(429).json({error:'El servicio de IA alcanzó su límite de uso. Revisa la cuota o inténtalo más tarde.'});if(e?.status===401||e?.status===403)return res.status(503).json({error:'La configuración de acceso al servicio de IA no es válida. Revisa la clave y los permisos del servidor.'});return res.status(500).json({error:fallback});}
function textField(value,fallback,max){const v=String(value??fallback).trim();return v.slice(0,max)||fallback;}
function validMemoryUserId(value){const id=String(value||'').trim();return id.length>=32&&id.length<=100&&/^[a-zA-Z0-9_-]+$/.test(id)&&id!=='demo-user';}
app.post('/api/puntia/validate-pattern',(req,res)=>{
  const pattern=String(req.body?.pattern||'');
  if(!pattern.trim())return res.status(400).json({error:'Pega un patrón para validar.'});
  if(pattern.length>30000)return res.status(413).json({error:'El patrón supera el límite de 30,000 caracteres.'});
  const validation=validatePattern(pattern);
  res.set('Cache-Control','no-store').json({approved:isPatternApproved(validation),validation});
});
app.post('/api/puntia/chat',async(req,res)=>{try{const message=String(req.body?.message||'').trim();if(!message)return res.status(400).json({error:'Escribe un mensaje.'});if(message.length>8000)return res.status(413).json({error:'El mensaje supera el límite de 8000 caracteres.'});const rawUserId=String(req.body?.userId||'').trim();if(rawUserId&&!validMemoryUserId(rawUserId))return res.status(400).json({error:'Identificador de sesión no válido.'});const userId=rawUserId;const memories=userId?(await memoryStore.getRecent(userId,12)).map(x=>x.content).join('\n'):'';const context=memories?'Memoria relevante y reciente del usuario (úsala solo si ayuda):\n'+memories+'\n\nMensaje actual: '+message:message;const reply=await responseText([{role:'user',content:context}]);if(userId){const createdAt=new Date().toISOString();await memoryStore.append(userId,[{content:'Usuario: '+message,category:'conversation',createdAt},{content:'PuntIA: '+reply,category:'assistant_reply',createdAt}]);}res.json({reply,emotion:emotionFor(reply),memorySaved:Boolean(userId)})}catch(e){return sendApiError(res,e,'No se pudo responder. Inténtalo de nuevo.')}});

const crochetPro = createCrochetProClient({
  baseUrl: process.env.CROCHET_PRO_API_URL,
  accessToken: process.env.CROCHET_PRO_ACCESS_TOKEN,
  timeoutMs: Number(process.env.CROCHET_PRO_TIMEOUT_MS || 90000),
});
app.post('/api/puntia/universal-design', async (req,res) => {
  const userId=String(req.body?.userId||'').trim();
  if(!validMemoryUserId(userId)) return res.status(400).json({error:'No se pudo identificar tu sesión. Recarga PuntIA e inténtalo de nuevo.'});
  const description=String(req.body?.description||'').trim();
  if(description.length<5) return res.status(400).json({error:'Describe el amigurumi que quieres diseñar.'});
  if(description.length>4000) return res.status(413).json({error:'La descripción supera 4,000 caracteres.'});
  const constraints=req.body?.constraints && typeof req.body.constraints==='object' && !Array.isArray(req.body.constraints) ? req.body.constraints : {};
  try {
    const result=await crochetPro.proposeDesign({description,constraints});
    if(result?.validation?.valid!==true || !result?.pattern || !Array.isArray(result.pattern.pieces) || !result.pattern.pieces.length) {
      return res.status(502).json({error:'El motor devolvió un patrón incompleto o sin validación matemática. No se guardó.'});
    }
    const pattern=result.pattern;
    const notice=String(result.notice||'Patrón validado matemáticamente; requiere revisión humana y muestra tejida.').slice(0,1500);
    const project=await projectStore.upsert(userId,{
      name:String(pattern.name||'Proyecto PuntIA').slice(0,120),
      description:String(pattern.description||description).slice(0,1000),
      pattern:JSON.stringify(pattern),
      level:String(pattern.metadata?.skill_level||'por definir').slice(0,40),
      size:pattern.metadata?.estimated_height_cm ? String(pattern.metadata.estimated_height_cm)+' cm' : 'Por calibrar',
      style:'Diseño compuesto · Crochet Pro Universal',
      notes:notice,
      status:'draft',
      progress:0
    });
    res.set('Cache-Control','no-store').json({
      ok:true, saved:true, project,
      proposal:result.proposal, pattern,
      assembly:result.assembly,
      validation:result.validation,
      verification_status:pattern.verification_status||'draft',
      notice
    });
  } catch(e) {
    const status=e?.status||e?.statusCode||0;
    console.error('PuntIA Crochet Pro integration failed:',status||e?.code||e?.name||'unknown');
    if(e?.code==='CROCHET_PRO_NOT_CONFIGURED') return res.status(503).json({error:'El motor universal aún no está conectado en el servidor. Configura CROCHET_PRO_API_URL y CROCHET_PRO_ACCESS_TOKEN como secretos.'});
    if(status===401||status===403) return res.status(503).json({error:'El motor universal rechazó la credencial de servicio. Revisa CROCHET_PRO_ACCESS_TOKEN en el hosting.'});
    if(status===422) return res.status(422).json({error:'El diseño necesita ajustes antes de poder generar un patrón. Simplifica o precisa la descripción.'});
    if(status===503) return res.status(503).json({error:'El motor universal no tiene configurada su IA o no está disponible.'});
    if(e?.name==='AbortError'||e?.code==='ETIMEDOUT') return res.status(504).json({error:'El motor tardó demasiado en responder. Inténtalo de nuevo.'});
    return res.status(502).json({error:'No se pudo completar el diseño con el motor universal.'});
  }
});

app.post('/api/puntia/generate-pattern',async(req,res)=>{
  let reservationId=null;
  try{
    const userId=String(req.body?.userId||'').trim();
    if(!validMemoryUserId(userId))return res.status(400).json({error:'No se pudo identificar tu sesión. Recarga PuntIA e inténtalo de nuevo.'});
    const quota=await adminIntegration.reservePattern(userId);
    if(!quota.allowed)return res.status(429).json({error:quota.message});
    reservationId=quota.id;
    const name=textField(req.body?.name,'amigurumi',160),level=textField(req.body?.level,'Intermedio',60),height=textField(req.body?.height,'15 cm',40),style=textField(req.body?.style,'tierno y clásico',120),caseId=textField(req.body?.caseId,'',80);
    const pandaSpec=caseId==='PUNTIA-PANDA-001'
      ? 'CASO DE ACEPTACIÓN PUNTIA-PANDA-001: recrea un panda hamburguesero de aproximadamente 19 cm. Nivel intermedio, piezas separadas cosidas. Incluye cabeza blanca ancha, orejas negras, parches oculares negros, hocico, mejillas rosas, polo naranja con cuello, mangas y botones, brazos y manos negras, pantalón azul marino, tenis negros/blancos y gorra naranja con visera. Entrega cada pieza vuelta por vuelta, con instrucción, puntos consumidos y total final; explica posición y método de costura. No afirmes haber analizado una foto si no se adjuntó en esta solicitud.'
      : '';
    const prompt=buildPatternPrompt({name,level,height,style,caseSpec:pandaSpec});
    let pattern=await responseText([{role:'user',content:prompt}]);
    if(pattern.length<80)throw new Error('La respuesta generada fue demasiado corta.');
    let validation=validatePattern(pattern);
    let repairAttempts=0;
    while(!isPatternApproved(validation)&&repairAttempts<2){
      const repairedPattern=await responseText([{role:'user',content:buildPatternRepairPrompt({name,pattern,validation})}]);
      if(repairedPattern.length<80)throw new Error('La corrección automática devolvió una respuesta demasiado corta.');
      pattern=repairedPattern;
      validation=validatePattern(pattern);
      repairAttempts++;
    }
    await adminIntegration.finishPattern(reservationId,true);
    reservationId=null;
    res.json({pattern,name,height,level,approved:isPatternApproved(validation),repairAttempts,validation:{checkedRounds:validation.checkedRounds,validRounds:validation.validRounds,invalidRounds:validation.invalidRounds,unverifiedRounds:validation.unverifiedRounds,results:validation.results}});
  }catch(e){
    await adminIntegration.finishPattern(reservationId,false,e?.message).catch(()=>{});
    return sendApiError(res,e,'No se pudo generar el patrón. Inténtalo de nuevo.');
  }
});app.post('/api/puntia/diagnose',upload.single('image'),async(req,res)=>{try{if(!req.file)return res.status(400).json({error:'Falta la imagen.'});const activeClient=await getClient();if(!activeClient)return res.status(503).json({error:'OPENAI_API_KEY no configurada'});const b64=req.file.buffer.toString('base64');const data=`data:${req.file.mimetype};base64,${b64}`;const r=await activeClient.responses.create({model:VISION_MODEL,instructions:`${SYSTEM}\nAnaliza la imagen de tejido como instructor de crochet. Identifica solamente problemas visibles o indica que no son concluyentes. Explica: problema, dónde, por qué puede ocurrir, cómo corregirlo y cómo evitarlo.`,input:[{role:'user',content:[{type:'input_text',text:'Analiza esta pieza de crochet y dame un diagnóstico práctico.'},{type:'input_image',image_url:data}]}]});res.json({analysis:r.output_text||'No fue posible obtener un análisis.'})}catch(e){return sendApiError(res,e,'No se pudo analizar la imagen. Verifica el archivo e inténtalo de nuevo.')}});
// --- PuntIA virtual companion: persistent memory and emotion state ---
const memoryStore=createMemoryStore();
function emotionFor(text){const t=String(text||'').toLowerCase();if(/felicidades|lo logramos|¡listo|excelente|genial|perfecto/.test(t))return 'excited';if(/no te preocupes|vamos con calma|lo corregimos|error|difícil/.test(t))return 'concerned';if(/patrón|patron|vuelta|puntos|materiales|paso a paso/.test(t))return 'focused';if(/¿qué|cuéntame|qué te gustaría|explorar/.test(t))return 'curious';return 'happy'}
app.get('/api/puntia/memory/:userId',async(req,res)=>{try{const userId=String(req.params.userId||'').trim().slice(0,100);if(!validMemoryUserId(userId))return res.status(404).json({error:'Memoria no encontrada.'});res.json({items:await memoryStore.getRecent(userId,50)});}catch(e){console.error('PuntIA memory read failed:',e?.code||e?.name||'unknown');res.status(503).json({error:'No se pudo consultar la memoria. Inténtalo de nuevo.'});}});
app.post('/api/puntia/memory',async(req,res)=>{try{const userId=String(req.body?.userId||'').trim().slice(0,100);if(!validMemoryUserId(userId))return res.status(400).json({error:'Identificador de sesión no válido.'});const content=String(req.body?.content||'').trim().slice(0,2000);const category=String(req.body?.category||'note').slice(0,40);if(!content)return res.status(400).json({error:'La memoria está vacía.'});await memoryStore.append(userId,[{content,category,createdAt:new Date().toISOString()}]);res.json({saved:true,count:(await memoryStore.getRecent(userId,200)).length});}catch(e){console.error('PuntIA memory write failed:',e?.code||e?.name||'unknown');res.status(503).json({error:'No se pudo guardar la memoria. Inténtalo de nuevo.'});}});
app.delete('/api/puntia/memory/:userId',async(req,res)=>{try{const userId=String(req.params.userId||'').trim().slice(0,100);if(!validMemoryUserId(userId))return res.status(404).json({error:'Memoria no encontrada.'});await memoryStore.deleteSession(userId);res.json({deleted:true});}catch(e){console.error('PuntIA memory delete failed:',e?.code||e?.name||'unknown');res.status(503).json({error:'No se pudo borrar la memoria. Inténtalo de nuevo.'});}});
app.get(/.*/,(req,res)=>res.sendFile(path.join(__dirname,'public','index.html')));
app.use((err,req,res,next)=>{if(err instanceof multer.MulterError){const status=err.code==='LIMIT_FILE_SIZE'?413:400;return res.status(status).json({error:err.code==='LIMIT_FILE_SIZE'?'La imagen supera el límite de 8 MB.':'No se pudo recibir la imagen.'});}if(err?.message==='Formato de imagen no admitido. Usa JPG, PNG, WEBP o GIF.')return res.status(415).json({error:err.message});console.error('PuntIA request error:',err?.name||'unknown');return res.status(500).json({error:'Error interno del servidor.'});});

const port=Number(process.env.PORT||8080);
Promise.all([adminIntegration.init(),memoryStore.init(),projectStore.init()]).then(()=>app.listen(port,()=>console.log(`PuntIA v3 escuchando en ${port} (admin: ${adminIntegration.isConfigured?'configurado' :'pendiente de variables'}, memoria: ${memoryStore.kind})`))).catch(e=>{console.error('No se pudo inicializar PuntIA:',e?.code||e?.name||'unknown');process.exit(1);});
