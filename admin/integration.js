'use strict';
const crypto = require('crypto');
const path = require('path');
const { loadKey, encrypt, decrypt, redact } = require('./lib/crypto');
const { createStore } = require('./lib/store');
const ai = require('./lib/openai');

function createAdminIntegration(express, appDir) {
  const router = express.Router();
  const store = createStore();
  const configured = Boolean(process.env.ADMIN_PASSWORD && process.env.ENCRYPTION_KEY);
  let key = null, sessionSecret = null, passHash = null;
  if (configured) {
    key = loadKey(process.env.ENCRYPTION_KEY);
    sessionSecret = crypto.createHmac('sha256', key).update('puntia-admin-session-v1').digest();
    passHash = crypto.createHash('sha256').update(process.env.ADMIN_PASSWORD).digest();
  }
  const secure = process.env.NODE_ENV === 'production';
  const failures = new Map();
  const ip = req => String(req.ip || req.socket.remoteAddress || 'unknown').trim();
  const startOfDay = () => { const d = new Date(); d.setUTCHours(0,0,0,0); return d.getTime(); };
  const int = (v,d,min,max) => { const n=parseInt(v,10); return Number.isFinite(n)?Math.min(max,Math.max(min,n)):d; };
  const cookies = req => Object.fromEntries(String(req.headers.cookie||'').split(';').map(x=>x.trim().split('=')).filter(x=>x[0]).map(([k,...v])=>[k,v.join('=')]));
  const sign = p => { const b=Buffer.from(JSON.stringify(p)).toString('base64url'); return b+'.'+crypto.createHmac('sha256',sessionSecret).update(b).digest('base64url'); };
  function verify(token) {
    if (!configured || !token) return false;
    const [b,s]=token.split('.'); if(!b||!s) return false;
    const expected=crypto.createHmac('sha256',sessionSecret).update(b).digest('base64url');
    if(s.length!==expected.length || !crypto.timingSafeEqual(Buffer.from(s),Buffer.from(expected))) return false;
    try { return JSON.parse(Buffer.from(b,'base64url').toString()).exp>Date.now(); } catch { return false; }
  }
  const isAdmin = req => verify(cookies(req).puntia_admin);
  const sendError = (res,status,error) => res.status(status).set('Cache-Control','no-store').json({error});
  async function getApiKey() {
    if (!configured) return null;
    const enc=await store.get('openai_key_enc');
    if(!enc) return null;
    try { return decrypt(enc,key); } catch { return null; }
  }
  async function limits() { return {daily:int(await store.get('daily_cap'),50,0,100000),perUser:int(await store.get('user_cap'),3,0,1000)}; }
  async function checkLimit(user) {
    const lim=await limits(), since=startOfDay(), today=await store.countUsage(since);
    if(today>=lim.daily) return {allowed:false,message:'Se alcanzó el límite diario de patrones. Vuelve mañana.'};
    if(lim.perUser>0 && await store.countUsage(since,user)>=lim.perUser) return {allowed:false,message:'Llegaste a tu límite diario de patrones. Vuelve mañana.'};
    return {allowed:true};
  }
  async function reservePattern(user) {
    const normalized = String(user || '').trim().slice(0,180);
    if (!normalized) return { allowed: false, message: 'Identificador de usuario no válido.' };
    return store.reserveUsage(normalized, startOfDay(), await limits());
  }
  async function finishPattern(id, ok, err) {
    if (id) await store.finishUsage(id, ok, err ? redact(err) : null);
  }
  async function recordUsage(user,ok,err) { await store.addUsage({ts:Date.now(),user:String(user||'unknown').slice(0,180),ok:Boolean(ok),err:err?redact(err):null}); }
  router.get('/admin',(req,res)=>res.sendFile(path.join(appDir,'public','admin.html')));
  router.get('/admin-config-status',(req,res)=>res.status(200).json({configured}));
  router.post('/api/admin/login',async(req,res)=>{
    if(!configured) return sendError(res,503,'El panel requiere ADMIN_PASSWORD y ENCRYPTION_KEY en las variables del servidor.');
    const k=ip(req),f=failures.get(k);
    if(f&&f.until>Date.now()) return sendError(res,429,'Demasiados intentos. Espera 15 minutos.');
    const given=crypto.createHash('sha256').update(String(req.body?.password||'')).digest();
    if(!crypto.timingSafeEqual(given,passHash)){const n=(f?.n||0)+1;failures.set(k,{n,until:n>=5?Date.now()+15*60000:0});return sendError(res,401,'Contraseña incorrecta.');}
    failures.delete(k);
    const token=sign({exp:Date.now()+8*3600000});
    res.set('Set-Cookie',`puntia_admin=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secure?'; Secure':''}`);
    return res.set('Cache-Control','no-store').json({ok:true});
  });
  router.post('/api/admin/logout',(req,res)=>{res.set('Set-Cookie',`puntia_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure?'; Secure':''}`);res.json({ok:true});});
  router.use('/api/admin',(req,res,next)=>{
    if(!configured) return sendError(res,503,'Panel administrativo no configurado.');
    if(req.path==='/login'||req.path==='/logout') return next();
    if(!isAdmin(req)) return sendError(res,401,'No autorizado.');
    if(req.method!=='GET' && req.get('X-Requested-With')!=='puntia-admin') return sendError(res,403,'Solicitud no permitida.');
    next();
  });
  router.get('/api/admin/status',async(req,res)=>{
    const stored=await store.get('openai_key_enc'),apiKey=await getApiKey()||process.env.OPENAI_API_KEY||null;
    res.set('Cache-Control','no-store').json({hasKey:Boolean(stored||process.env.OPENAI_API_KEY),keyReadable:Boolean(apiKey),keySource:stored?'panel':(process.env.OPENAI_API_KEY?'environment':null),last4:apiKey?apiKey.slice(-4):null,limits:await limits(),today:await store.countUsage(startOfDay()),errors:(await store.recentErrors(10)).map(e=>({ts:e.ts,err:redact(e.err||'')})),storage:store.kind});
  });
  router.put('/api/admin/key',async(req,res)=>{
    const k=String(req.body?.key||'').trim();
    if(!/^sk-[A-Za-z0-9_-]{20,}$/.test(k)) return sendError(res,400,'La clave no tiene el formato esperado (sk-...).');
    await store.set('openai_key_enc',encrypt(k,key));res.json({ok:true,last4:k.slice(-4)});
  });
  router.delete('/api/admin/key',async(req,res)=>{await store.del('openai_key_enc');res.json({ok:true});});
  router.post('/api/admin/test',async(req,res)=>{
    const apiKey=await getApiKey()||process.env.OPENAI_API_KEY;if(!apiKey)return res.status(400).json({ok:false,message:'No hay una clave de OpenAI configurada.'});
    try { await ai.testKey(apiKey);return res.json({ok:true,message:'Conexión correcta con OpenAI.'}); }
    catch(e){return res.json({ok:false,code:e.code||'error',message:redact(e.message)});}
  });
  router.put('/api/admin/limits',async(req,res)=>{
    await store.set('daily_cap',int(req.body?.daily,50,0,100000));await store.set('user_cap',int(req.body?.perUser,3,0,1000));
    res.json({ok:true,limits:await limits()});
  });
  return {router,store,getApiKey,checkLimit,reservePattern,finishPattern,recordUsage,init:()=>store.init(),isConfigured:configured};
}
module.exports = { createAdminIntegration };
