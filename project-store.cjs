'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');

function createProjectStore(options={}) {
  const databaseUrl=options.databaseUrl ?? process.env.DATABASE_URL;
  if(databaseUrl && !options.forceFile) return postgresStore(databaseUrl);
  const file=options.file || path.join(process.env.PUNTIA_DATA_DIR || path.join(__dirname,'data'),'puntia-projects.json');
  return fileStore(file);
}
function cleanProject(input) {
  const name=String(input?.name||'').trim().slice(0,120);
  if(!name) throw new Error('El proyecto necesita un nombre.');
  const status=['not_started','in_progress','paused','completed'].includes(input?.status)?input.status:'in_progress';
  const progress=Number.isFinite(Number(input?.progress))?Math.max(0,Math.min(100,Math.round(Number(input.progress)))):0;
  return {
    name,
    description:String(input?.description||'').trim().slice(0,500),
    pattern:String(input?.pattern||'').trim().slice(0,30000),
    level:String(input?.level||'').trim().slice(0,60),
    size:String(input?.size||'').trim().slice(0,40),
    style:String(input?.style||'').trim().slice(0,120),
    notes:String(input?.notes||'').trim().slice(0,5000),
    status,
    progress
  };
}
function toProject(row) {
  return {id:String(row.id),name:row.name,description:row.description||'',pattern:row.pattern||'',level:row.level||'',size:row.size||'',style:row.style||'',notes:row.notes||'',status:row.status||'in_progress',progress:Number(row.progress||0),createdAt:new Date(row.created_at||row.createdAt).toISOString(),updatedAt:new Date(row.updated_at||row.updatedAt).toISOString()};
}
function postgresStore(connectionString) {
  const {Pool}=require('pg');
  const pool=new Pool({connectionString,ssl:{rejectUnauthorized:true},max:5});
  return {
    kind:'postgres',
    async init() {
      await pool.query(`CREATE TABLE IF NOT EXISTS puntia_projects (
        id BIGSERIAL PRIMARY KEY,user_id TEXT NOT NULL,name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),UNIQUE(user_id,name)
      )`);
      await pool.query("ALTER TABLE puntia_projects ADD COLUMN IF NOT EXISTS pattern TEXT NOT NULL DEFAULT ''");
      await pool.query("ALTER TABLE puntia_projects ADD COLUMN IF NOT EXISTS level TEXT NOT NULL DEFAULT ''");
      await pool.query("ALTER TABLE puntia_projects ADD COLUMN IF NOT EXISTS size TEXT NOT NULL DEFAULT ''");
      await pool.query("ALTER TABLE puntia_projects ADD COLUMN IF NOT EXISTS style TEXT NOT NULL DEFAULT ''");
      await pool.query("ALTER TABLE puntia_projects ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT ''");
      await pool.query("ALTER TABLE puntia_projects ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'in_progress'");
      await pool.query("ALTER TABLE puntia_projects ADD COLUMN IF NOT EXISTS progress INTEGER NOT NULL DEFAULT 0");
      await pool.query('CREATE INDEX IF NOT EXISTS puntia_projects_user_updated_idx ON puntia_projects(user_id,updated_at DESC,id DESC)');
    },
    async list(userId) {
      const result=await pool.query('SELECT id,name,description,pattern,level,size,style,notes,status,progress,created_at,updated_at FROM puntia_projects WHERE user_id=$1 ORDER BY updated_at DESC,id DESC LIMIT 100',[userId]);
      return result.rows.map(toProject);
    },
    async upsert(userId,input) {
      const p=cleanProject(input);
      const result=await pool.query(`INSERT INTO puntia_projects(user_id,name,description,pattern,level,size,style,notes,status,progress)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT(user_id,name) DO UPDATE SET description=EXCLUDED.description,pattern=EXCLUDED.pattern,
        level=EXCLUDED.level,size=EXCLUDED.size,style=EXCLUDED.style,notes=EXCLUDED.notes,
        status=EXCLUDED.status,progress=EXCLUDED.progress,updated_at=now()
        RETURNING id,name,description,pattern,level,size,style,notes,status,progress,created_at,updated_at`,
        [userId,p.name,p.description,p.pattern,p.level,p.size,p.style,p.notes,p.status,p.progress]);
      return toProject(result.rows[0]);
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
      if(item){Object.assign(item,p,{updatedAt:now});}
      else {item={id:crypto.randomUUID(),...p,createdAt:now,updatedAt:now};items.push(item);}
      data[userId]=items.slice(-100);write(data);return item;
    },
    async healthCheck(){const probe=file+'.health-'+process.pid;fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(probe,'ok',{flag:'wx',mode:0o600});const ok=fs.readFileSync(probe,'utf8')==='ok';fs.unlinkSync(probe);if(!ok)throw new Error('La comprobación no coincidió');return {ok:true};}
  };
}
module.exports={createProjectStore,cleanProject};
