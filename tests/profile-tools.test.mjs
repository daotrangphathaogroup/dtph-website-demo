import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createBackend} from '../server/backend.mjs';
import {handleRequest} from '../server/next-handler.mjs';
function client(app){return async(path,method='GET',body,cookie)=>{const response=await handleRequest(app,new Request('http://127.0.0.1:5173/api'+path,{method,headers:{Origin:'http://127.0.0.1:5173',...(body?{'Content-Type':'application/json',Origin:'http://127.0.0.1:5173'}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined}));return {status:response.status,body:await response.json(),cookie:response.headers.getSetCookie()[0]?.split(';')[0]};};}
import {validValues,memoryStorage} from './profile-fixtures.mjs';

test('Profile deletion requires Admin/Dev, preserves history and removes active visibility',async()=>{
 const storage=memoryStorage(),{app,db}=await createBackend({dataDir:'memory://',rateLimits:false,storage});const call=client(app);
 try{
  const dev=(await call('/admin/login','POST',{username:'dev',password:'1@345678'})).cookie;
  for(const role of ['admin','manager'])await call('/admin/accounts','POST',{username:role,password:'Password@123',role},dev);
  const admin=(await call('/admin/login','POST',{username:'admin',password:'Password@123'})).cookie;
  const manager=(await call('/admin/login','POST',{username:'manager',password:'Password@123'})).cookie;
  for(const group of ['children','youth','congregation']){
   const idRequest=randomUUID();await call('/registrations/'+group,'POST',{requestId:idRequest,values:validValues()},dev);
   const id=(await db.query('SELECT member_id FROM registration_submissions WHERE request_id=$1',[idRequest])).rows[0].member_id;
   const before=(await db.query('SELECT * FROM members WHERE id=$1',[id])).rows[0],images=storage.images.size;
   assert.equal((await call('/members/'+id,'DELETE')).status,401);
   assert.equal((await call('/members/'+id,'DELETE',undefined,manager)).status,403);
   await db.query("INSERT INTO classes VALUES ($1,'Fixture',$2)",['class-'+id,group]);await db.query('INSERT INTO enrollments(member_id,class_id) VALUES($1,$2)',[id,'class-'+id]);
   assert.equal((await call('/members/'+id,'DELETE',undefined,admin)).status,200);
   assert.equal((await call('/members/'+id,'DELETE',undefined,dev)).status,200);
   const after=(await db.query('SELECT * FROM members WHERE id=$1',[id])).rows[0];assert.equal(after.registration_status,'rejected');assert.deepEqual({...after,registration_status:before.registration_status},before);
   assert.equal(storage.images.size,images);assert.equal((await db.query('SELECT count(*)::int n FROM enrollments WHERE member_id=$1',[id])).rows[0].n,1);
   assert.equal((await db.query("SELECT count(*)::int n FROM audit_log WHERE target=$1 AND action='member_delete'",[id])).rows[0].n,1);
   const state=(await call('/bootstrap','GET',undefined,admin)).body;assert.ok(!state.store.members.some(m=>m.id===id));assert.ok(!state.pendingRegistrations.some(m=>m.id===id));assert.ok(!state.store.enrollments.some(e=>e.memberId===id));
   assert.equal((await call('/registrations/'+id+'/approve','POST',{},dev)).status,409);
  }
  assert.equal((await call('/members/missing','DELETE',undefined,dev)).status,404);
 }finally{await db.close()}
});
test('Caregiver is optional staff-only free text in every group',async()=>{
 const {app,db}=await createBackend({dataDir:'memory://',rateLimits:false,storage:memoryStorage()});const call=client(app);
 try{
  const dev=(await call('/admin/login','POST',{username:'dev',password:'1@345678'})).cookie;
  for(const group of ['children','youth','congregation']){
   const requestId=randomUUID();await call('/registrations/'+group,'POST',{requestId,values:validValues()},dev);
   const id=(await db.query('SELECT member_id FROM registration_submissions WHERE request_id=$1',[requestId])).rows[0].member_id;
   for(const name of ['  Người chăm sóc ngoài hệ thống  ',id,'']){
    const r=await call('/members/'+id,'PATCH',{profileData:{caregiver:name}},dev);assert.equal(r.status,200);assert.equal(r.body.member.profileData.caregiver,name.trim());assert.deepEqual(r.body.member.references,{});
   }
   assert.equal((await call('/members/'+id,'PATCH',{profileData:{caregiver:'x'.repeat(201)}},dev)).status,400);
   const schema=(await call('/registration-schemas/'+group,'GET',undefined,dev)).body.schema;assert.equal(schema.fields.find(f=>f.key==='caregiver').type,'text');
   assert.equal((await call('/registrations/'+group,'POST',{requestId:randomUUID(),values:validValues({caregiver:'Forged'})})).status,400);
  }
 }finally{await db.close()}
});
test('Caregiver migration resolves old IDs once without replacing subsequent text',async()=>{
 const {db}=await createBackend({dataDir:'memory://',rateLimits:false});
 try{
  await db.query(`INSERT INTO members(id,name,"group",profile_data) VALUES ('carer','Huynh đệ chăm sóc','youth','{}'),('person','Fixture','children','{"caregiver":"carer","notes":"Keep"}')`);
  await db.query("DELETE FROM app_meta WHERE key='caregiver_plain_text_v1'");
  const sql=await readFile(new URL('../server/migrations/018_caregiver_text.sql',import.meta.url),'utf8');await db.exec(sql);
  assert.deepEqual((await db.query("SELECT profile_data FROM members WHERE id='person'")).rows[0].profile_data,{caregiver:'Huynh đệ chăm sóc',notes:'Keep'});
  await db.query(`UPDATE members SET profile_data='{"caregiver":"carer"}' WHERE id='person'`);await db.exec(sql);
  assert.equal((await db.query("SELECT profile_data->>'caregiver' v FROM members WHERE id='person'")).rows[0].v,'carer');
 }finally{await db.close()}
});
