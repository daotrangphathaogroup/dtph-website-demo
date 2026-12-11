import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,stat,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createAiSettings,DEFAULT_AI_MODEL} from '../server/ai-settings.mjs';
import {createBackend} from '../server/backend.mjs';
import {staffClient} from './profile-fixtures.mjs';
const key='fixture-google-key-1234567890';
const routerStatus={primary:'google',openrouterModel:'google/gemini-2.5-flash-lite',openrouterConfigured:false};
const routerRaw={primary:'google',openrouterModel:'google/gemini-2.5-flash-lite',openrouterApiKey:''};
test('AI settings encrypt the key, survive restart, preserve it on model change, and fail closed on wrong secret',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'ai-config-test-')),file=path.join(dir,'ai.json');
 try{
  const config=createAiSettings({secret:'fixture-secret',file,env:{}});
  assert.deepEqual(await config.status(),{configured:false,model:DEFAULT_AI_MODEL,...routerStatus});
  await config.save({apiKey:key,model:'gemini-4-hydrogen'});
  assert.ok(!(await readFile(file,'utf8')).includes(key));assert.equal((await stat(file)).mode&0o777,0o600);
  const restarted=createAiSettings({secret:'fixture-secret',file,env:{}});assert.equal((await restarted.read()).apiKey,key);
  assert.deepEqual(await restarted.save({model:DEFAULT_AI_MODEL}),{configured:true,model:DEFAULT_AI_MODEL,...routerStatus});
  assert.equal((await restarted.read()).apiKey,key);
  await assert.rejects(createAiSettings({secret:'wrong-secret',file,env:{}}).read());
  await assert.rejects(config.save({model:'../../other-service',apiKey:key}),e=>e.status===400);
  await assert.rejects(config.save({model:DEFAULT_AI_MODEL,apiKey:'short'}),e=>e.status===400);
  assert.equal((await config.read()).apiKey,key);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('AI settings use environment as fallback and serialize concurrent saves',async()=>{
 const config=createAiSettings({secret:'fixture',env:{GEMINI_API_KEY:key}});
 await Promise.all([config.save({model:'gemini-4-hydrogen',apiKey:key+'new'}),config.save({model:DEFAULT_AI_MODEL})]);
 assert.deepEqual(await config.read(),{model:DEFAULT_AI_MODEL,apiKey:key+'new',...routerRaw});
});
test('Only Dev can manage AI; saved model/key are used by connection test without returning the secret',async()=>{
 const {app,db}=await createBackend({dataDir:'memory://',rateLimits:false});
 let request;
 const mocked=mock.method(globalThis,'fetch',async(url,options)=>{request={url,headers:options.headers,body:JSON.parse(options.body)};return Response.json({status:'completed',steps:[{type:'model_output',content:[{type:'text',text:JSON.stringify({summary:'Kết nối thành công',findings:[]})}]}]});});
 try{
  const call=staffClient(app,db);
  assert.equal((await call('/admin/ai')).status,401);
  const dev=(await call('/admin/login','POST',{username:'dev',password:'1@345678'})).cookie;
  const saved=await call('/admin/ai','PUT',{model:'gemini-4-hydrogen',apiKey:key},dev);assert.equal(saved.status,200);assert.deepEqual(saved.body,{model:'gemini-4-hydrogen',configured:true,...routerStatus});
  assert.ok(!JSON.stringify((await call('/admin/ai','GET',undefined,dev)).body).includes(key));
  assert.equal((await call('/admin/ai/test','POST',{},dev)).status,200);assert.equal(request.body.model,'gemini-4-hydrogen');assert.equal(request.headers['x-goog-api-key'],key);assert.equal(request.body.store,false);
  for(const role of ['admin','manager']){
   await call('/admin/accounts','POST',{username:'aitest'+role,password:'TestOnly@123',role},dev);
   const cookie=(await call('/admin/login','POST',{username:'aitest'+role,password:'TestOnly@123'})).cookie;
   assert.equal((await call('/admin/ai','GET',undefined,cookie)).status,403);
   assert.equal((await call('/admin/ai','PUT',{model:DEFAULT_AI_MODEL,apiKey:key},cookie)).status,403);
   assert.equal((await call('/admin/ai/test','POST',{},cookie)).status,403);
  }
  await db.query('UPDATE staff_sessions SET expires_at=$1',[Date.now()+8*3600000-700000]);
  assert.equal((await call('/admin/ai','PUT',{model:DEFAULT_AI_MODEL},dev)).status,403);
 }finally{mocked.mock.restore();await db.close();}
});

test('Production settings persist encrypted across instances with only dedicated table privileges',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {db}=await createBackend({dataDir:'memory://',rateLimits:false});
 try{
  await db.exec('CREATE ROLE dtph_runtime');
  await db.exec(await readFile(new URL('../server/migrations/021_ai_settings.sql',import.meta.url),'utf8'));
  await db.exec('SET ROLE dtph_runtime');
  const one=createAiSettings({secret:'production-fixture',database:db,env:{}}),two=createAiSettings({secret:'production-fixture',database:db,env:{}});
  await one.save({model:'gemini-4-hydrogen',apiKey:key});assert.equal((await two.read()).apiKey,key);
  assert.ok(!JSON.stringify((await db.query('SELECT value FROM ai_settings')).rows).includes(key));
  await assert.rejects(db.query('SELECT * FROM app_meta'),e=>e.code==='42501');
  await assert.rejects(db.query('DELETE FROM ai_settings'),e=>e.code==='42501');
 }finally{await db.exec('RESET ROLE');await db.close();}
});
