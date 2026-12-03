import test from 'node:test';
import assert from 'node:assert/strict';
import {createBackend} from '../server/backend.mjs';
import {handleRequest} from '../server/next-handler.mjs';
function client(app){return async(path,method='GET',body,cookie)=>{const response=await handleRequest(app,new Request('http://127.0.0.1:5173/api'+path,{method,headers:{...(body?{'Content-Type':'application/json',Origin:'http://127.0.0.1:5173'}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined}));return {status:response.status,body:await response.json(),cookie:response.headers.getSetCookie()[0]?.split(';')[0]};};}
import {memoryStorage} from './profile-fixtures.mjs';

test('Duplicate resolution is staff-only, verified, atomic and keeps discarded records',async()=>{
 const {app,db}=await createBackend({dataDir:'memory://',rateLimits:false,storage:memoryStorage()});
 const call=client(app);
 async function member(id,status,{name='Nguyễn Minh An',birthday='2000-01-01',phone='0901234567'}={}){
  await db.query(`INSERT INTO members(id,name,birthday,phone,"group",profile_data,registration_status) VALUES ($1,$2,$3,$4,'youth',$5::jsonb,$6)`,[id,name,birthday,phone,JSON.stringify({name,birthday,phone,notes:'Giữ nguyên thông tin'}),status]);
 }
 try{
  const dev=(await call('/admin/login','POST',{username:'dev',password:'1@345678'})).cookie;
  for(const role of ['admin','manager'])await call('/admin/accounts','POST',{username:role,password:'Password@123',role},dev);
  const admin=(await call('/admin/login','POST',{username:'admin',password:'Password@123'})).cookie;
  const manager=(await call('/admin/login','POST',{username:'manager',password:'Password@123'})).cookie;
  await member('old','approved');await member('new','pending');
  const path='/registrations/new/resolve-duplicate',body={candidateId:'old',discard:'candidate'};
  assert.equal((await call(path,'POST',body)).status,401);
  assert.equal((await call(path,'POST',body,manager)).status,403);
  assert.equal((await call(path,'POST',{...body,candidateId:'new'},dev)).status,400);
  assert.equal((await call(path,'POST',{...body,candidateId:'missing'},dev)).status,404);
  await member('namesake','approved',{birthday:'1990-01-01',phone:'0987654321'});
  assert.equal((await call(path,'POST',{...body,candidateId:'namesake'},dev)).status,409);
  const before=(await db.query("SELECT * FROM members WHERE id='old'")).rows[0];
  const result=await call(path,'POST',body,admin);assert.equal(result.status,200);assert.equal(result.body.discardedId,'old');
  const after=(await db.query("SELECT * FROM members WHERE id='old'")).rows[0];
  assert.deepEqual({...after,registration_status:before.registration_status},before);
  assert.equal(after.registration_status,'rejected');
  assert.equal((await db.query("SELECT registration_status FROM members WHERE id='new'")).rows[0].registration_status,'pending');
  assert.equal((await call(path,'POST',{...body,discard:'pending'},dev)).status,409);
  const state=(await call('/bootstrap','GET',undefined,dev)).body;
  assert.ok(!state.store.members.some(m=>m.id==='old'));assert.ok(state.pendingRegistrations.some(m=>m.id==='new'));
  await member('old-2','pending');await member('new-2','pending');
  assert.equal((await call('/registrations/new-2/resolve-duplicate','POST',{candidateId:'old-2',discard:'pending'},dev)).body.discardedId,'new-2');
  assert.equal((await db.query("SELECT registration_status FROM members WHERE id='old-2'")).rows[0].registration_status,'pending');
  assert.equal((await db.query("SELECT count(*)::int n FROM audit_log WHERE action='registration_duplicate_discard'")).rows[0].n,2);
  assert.equal((await call('/registrations/new-2/approve','POST',{},dev)).status,409);
 }finally{await db.close();}
});
