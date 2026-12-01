const {Pool}=require('pg');

let pool;
let ready;

function databaseUrl(){
 return String(process.env.DATABASE_URL||'').trim();
}

function enabled(){
 return Boolean(databaseUrl());
}

function getPool(){
 if(!enabled())return null;

 if(!pool){
  pool=new Pool({
   connectionString:databaseUrl(),
   ssl:/localhost|127\.0\.0\.1/.test(databaseUrl())
    ? false
    : {rejectUnauthorized:false},
   max:5,
   idleTimeoutMillis:30000,
   connectionTimeoutMillis:10000
  });

  pool.on('error',error=>{
   console.error('[database]',error.message);
  });
 }

 return pool;
}

async function initDatabase(){
 if(!enabled())return false;
 if(ready)return ready;

 ready=(async()=>{
  const db=getPool();

  await db.query(`
   CREATE TABLE IF NOT EXISTS liquid_projects (
    id uuid PRIMARY KEY,
    external_user_id text NOT NULL,
    external_username text,
    title text NOT NULL,
    query text NOT NULL,
    variant_index integer NOT NULL CHECK (variant_index BETWEEN 0 AND 6),
    layout text NOT NULL,
    plan_json jsonb NOT NULL,
    page_json jsonb NOT NULL,
    selected_images_json jsonb NOT NULL DEFAULT '[]'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
   );

   CREATE INDEX IF NOT EXISTS liquid_projects_user_updated_idx
    ON liquid_projects (external_user_id, updated_at DESC);

   CREATE TABLE IF NOT EXISTS liquid_project_versions (
    id bigserial PRIMARY KEY,
    project_id uuid NOT NULL REFERENCES liquid_projects(id) ON DELETE CASCADE,
    version_number integer NOT NULL,
    page_json jsonb NOT NULL,
    selected_images_json jsonb NOT NULL DEFAULT '[]'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE(project_id, version_number)
   );
  `);

  return true;
 })().catch(error=>{
  ready=null;
  throw error;
 });

 return ready;
}

function rowSummary(row){
 return {
  id:row.id,
  title:row.title,
  query:row.query,
  variantIndex:row.variant_index,
  layout:row.layout,
  hasPage:row.page_json!==null,
  createdAt:row.created_at,
  updatedAt:row.updated_at
 };
}

async function listProjects(userId){
 await initDatabase();
 const result=await getPool().query(
  `SELECT id,title,query,variant_index,layout,page_json,created_at,updated_at
   FROM liquid_projects
   WHERE external_user_id=$1
   ORDER BY updated_at DESC
   LIMIT 100`,
  [userId]
 );
 return result.rows.map(rowSummary);
}

async function getProject(userId,id){
 await initDatabase();
 const result=await getPool().query(
  `SELECT * FROM liquid_projects
   WHERE id=$1 AND external_user_id=$2`,
  [id,userId]
 );
 const row=result.rows[0];
 if(!row)return null;

 return {
  ...rowSummary(row),
  externalUsername:row.external_username,
  plan:row.plan_json,
  page:row.page_json,
  selectedImages:row.selected_images_json
 };
}

async function saveProject({
 id,userId,username,title,query,variantIndex,layout,plan,page,selectedImages=[]
}){
 await initDatabase();
 const client=await getPool().connect();

 try{
  await client.query('BEGIN');
   const existing=await client.query(
    'SELECT id FROM liquid_projects WHERE id=$1 AND external_user_id=$2 FOR UPDATE',
    [id,userId]
   );

   if(existing.rowCount){
    await client.query(
     `INSERT INTO liquid_project_versions
      (project_id,version_number,page_json,selected_images_json)
      SELECT $1,COALESCE(MAX(version_number),0)+1,$2::jsonb,$3::jsonb
      FROM liquid_project_versions WHERE project_id=$1`,
     [id,JSON.stringify(page),JSON.stringify(selectedImages)]
    );

    await client.query(
     `UPDATE liquid_projects SET
       external_username=$3,title=$4,query=$5,variant_index=$6,layout=$7,
       plan_json=$8::jsonb,page_json=$9::jsonb,selected_images_json=$10::jsonb,
       updated_at=now()
      WHERE id=$1 AND external_user_id=$2`,
     [id,userId,username||null,title,query,variantIndex,layout,
      JSON.stringify(plan),JSON.stringify(page),JSON.stringify(selectedImages)]
    );
   }else{
    await client.query(
     `INSERT INTO liquid_projects
      (id,external_user_id,external_username,title,query,variant_index,layout,
       plan_json,page_json,selected_images_json)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb)`,
     [id,userId,username||null,title,query,variantIndex,layout,
      JSON.stringify(plan),JSON.stringify(page),JSON.stringify(selectedImages)]
    );

    await client.query(
     `INSERT INTO liquid_project_versions
      (project_id,version_number,page_json,selected_images_json)
      VALUES($1,1,$2::jsonb,$3::jsonb)`,
     [id,JSON.stringify(page),JSON.stringify(selectedImages)]
    );
   }

  await client.query('COMMIT');
 }catch(error){
  await client.query('ROLLBACK');
  throw error;
 }finally{
  client.release();
 }

 return getProject(userId,id);
}

async function deleteProject(userId,id){
 await initDatabase();
 const result=await getPool().query(
  'DELETE FROM liquid_projects WHERE id=$1 AND external_user_id=$2',
  [id,userId]
 );
 return result.rowCount>0;
}

module.exports={
 enabled,
 initDatabase,
 listProjects,
 getProject,
 saveProject,
 deleteProject
};
