'use strict';
const { redact } = require('./crypto');
const BASE=()=> (process.env.OPENAI_BASE_URL||'https://api.openai.com').replace(/\/$/,'');
const MODEL=()=>process.env.OPENAI_MODEL||'gpt-4o-mini';
class AIError extends Error { constructor(code,message){super(message);this.code=code;} }
async function chat(apiKey,body){
  let res;try{res=await fetch(BASE()+'/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+apiKey},body:JSON.stringify({model:MODEL(),...body}),signal:AbortSignal.timeout(60000)});}
  catch(e){throw new AIError('network','No se pudo conectar con OpenAI: '+redact(e.message));}
  let data=null;try{data=await res.json();}catch{}
  if(!res.ok){const msg=redact(data?.error?.message||res.statusText||'Error'),type=data?.error?.code||data?.error?.type||'';if(res.status===401)throw new AIError('invalid_key','La clave no es válida o fue revocada.');if(res.status===429&&/quota|billing|insufficient/i.test(type+' '+msg))throw new AIError('no_credit','La clave es válida pero la cuenta no tiene saldo.');if(res.status===429)throw new AIError('rate_limit','OpenAI está limitando las solicitudes.');throw new AIError('api_error',`OpenAI respondió ${res.status}: ${msg}`);}
  return data;
}
async function testKey(key){await chat(key,{messages:[{role:'user',content:'Responde solo: ok'}],max_tokens:5});return true;}
module.exports={chat,testKey,AIError};
