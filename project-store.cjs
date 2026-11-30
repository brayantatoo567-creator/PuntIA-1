'use strict';
const fs=require('node:fs');
const path=require('node:path');

function createProjectStore(options={}) {
  const databaseUrl=options.databaseUrl ?? process.env.DATABASE_URL;
  if(databaseUrl && !options.forceFile) return postgresStore(databaseUrl);
  const file=options.file || path.join(process.env.PUNTIA_DATA_DIR || path.join(__dirname,'data'),'puntia-projects.json');
  return fileStore(file);
}
function cleanProject(input) {
  const name=String(input?.name||'').trim().slice(0,120);
  if(!name) throw new Error('El proyecto necesita un nombre.');
  return {name,description:String(input?.description||'').trim().slice(0,500)};
}
function postgresStore(connectionString) {
  const {Pool}=require('pg');
  const pool=new Pool({connectionString,ssl:{rejectUnauthorized:true},max:5});
  return {
    kind:'postgres',
    async init() {
      await pool.query(`CREATE TABLE IF NOT EXISTS puntia_projects (
        id BIGSERIAL PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE(user_id,name)
      )`);
      await pool.query('CREATE INDEX IF NOT EXISTS puntia_projects_user_updated_idx ON puntia_projects(user_id,updated_at DESC,id DESC)');
    },
    async list(userId) {
      const result=await pool.query('SELECT id,name,description,created_at,updated_at FROM puntia_projects WHERE user_id=$1 ORDER BY updated_at DESC,id DESC LIMIT 100',[userId]);
      return result.rows.map(row=>({id:String(row.id),name:row.name,description:row.description,createdAt:new Date(row.created_at).toISOString(),updatedAt:new Date(row.updated_at).toISOString()}));
    },
    async upsert(userId,input) {
      const p=cleanProject(input);
      const result=await pool.query(`INSERT INTO puntia_projects(user_id,name,description) VALUES($1,$2,$3)
        ON CONFLICT(user_id,name) DO UPDATE SET description=EXCLUDED.description,updated_at=now()
        RETURNING id,name,description,created_at,updated_at`,[userId,p.name,p.description]);
      const row=result.rows[0];
      return {id:String(row.id),name:row.name,description:row.description,createdAt:new Date(row.created_at).toISOString(),updatedAt:new Date(row.updated_at).toISOString()};
    },
    async healthCheck(){await pool.query('SELECT 1');return {ok:true};}
  };
}
function fileStore(file) {
  function read(){try{return JSON.parse(fs.readFileSync(file,'utf8'))}catch{return {}}}
  function write(data){fs.mkdirSync(path.dirname(file),{recursive:true});const tmp=file+'.tmp';fs.writeFileSync(tmp,JSON.stringify(data,null,2),{mode:0o600});fs.renameSync(tmp,file);}
  return {
    kind:'file',
    async init(){fs.mkdirSync(path.dirname(file),{recursive:true});},
    async list(userId){return (read()[userId]||[]).slice().sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)).slice(0,100);},
    async upsert(userId,input){
      const p=cleanProject(input),data=read(),items=data[userId]||[],now=new Date().toISOString();
      let item=items.find(x=>x.name.toLocaleLowerCase()===p.name.toLocaleLowerCase());
      if(item){item.description=p.description;item.updatedAt=now;}
      else {item={id:require('node:crypto').randomUUID(),...p,createdAt:now,updatedAt:now};items.push(item);}
      data[userId]=items.slice(-100);write(data);return item;
    },
    async healthCheck(){const probe=file+'.health-'+process.pid;fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(probe,'ok',{flag:'wx',mode:0o600});const ok=fs.readFileSync(probe,'utf8')==='ok';fs.unlinkSync(probe);if(!ok)throw new Error('La comprobación no coincidió');return {ok:true};}
  };
}
module.exports={createProjectStore};
