import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analysisEvidence,matchesAnalysis,validateAnalysisFilters} from '../src/lib/analysis.ts';
import {emptyDashboardFilters} from '../src/lib/dashboard.ts';
import {analyzeWithGemini} from '../server/analysis.mjs';
import {createBackend} from '../server/backend.mjs';
import {staffClient} from './profile-fixtures.mjs';
const person=(extra={})=>({id:'secret-id',name:'PRIVATE NAME',phone:'0912345678',avatar:'/private-image',email:'private@example.com',address:'Tân Hạnh',area:'',referrer:'',joined:'',group:'youth',birthday:'2000-01-01',registrationStatus:'approved',submittedAt:'2026-04-01T04:00:00Z',profileData:{team:'1',phone:'0912345678',notes:'PRIVATE NOTE'},...extra});
const filters={...emptyDashboardFilters,year:'2026',month:4};
test('Evidence matches dashboard scope, excludes rejected and private fields, and actions match counts',()=>{
 const members=[person(),person({group:'children',birthday:'',profileData:{relativePhone:'',team:'2'}}),person({registrationStatus:'pending'}),person({registrationStatus:'rejected'}),person({submittedAt:'2025-04-01T00:00:00Z'})];
 const e=analysisEvidence(members,filters,'2026-12-10');
 assert.deepEqual(e.facts.map(x=>x.count),[2,1,1,1,0]);assert.equal(e.monthly.profiles[3],2);assert.equal(e.monthly.registrations[3],3);
 for(const marker of ['PRIVATE','secret-id','0912345678','private@example.com','private-image'])assert.ok(!JSON.stringify(e).includes(marker));
 assert.equal(members.slice(0,2).filter(m=>matchesAnalysis(m,'contact')).length,1);
 assert.equal(analysisEvidence(members,{...filters,group:'children'}).facts[0].count,1);
 for(const bad of [{...filters,month:13},{...filters,group:'admin'},{...filters,query:'secret'},null])assert.throws(()=>validateAnalysisFilters(bad));
});
test('Gemini request has no personal information, disables interaction storage, validates evidence references',async()=>{
 const evidence=analysisEvidence([person()],filters);let body;
 const run=output=>analyzeWithGemini(evidence,'overview',{apiKey:'fixture-only',fetchImpl:async(url,options)=>{assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/interactions');body=JSON.parse(options.body);return Response.json({status:'completed',steps:[{type:'model_output',content:[{type:'text',text:JSON.stringify(output)}]}]});}});
 const result=await run({summary:'Có một hồ sơ.',findings:[{fact:'all',explanation:'Kiểm tra thông tin khi cần.'}]});
 assert.equal(result.findings[0].fact,'all');assert.equal(body.store,false);assert.ok(!body.input.includes('PRIVATE'));assert.ok(!body.input.includes('0912345678'));
 await assert.rejects(run({summary:'X',findings:[{fact:'delete-all',explanation:'X'}]}),e=>e.status===502);
 await assert.rejects(analyzeWithGemini(evidence,'overview',{apiKey:''}),e=>e.status===503);
 await assert.rejects(analyzeWithGemini(evidence,'overview',{apiKey:'fixture',fetchImpl:async()=>new Response('',{status:429})}),e=>e.status===429);
});
test('Analysis API requires staff authentication and validates filters before provider access',async()=>{
 const {app,db}=await createBackend({dataDir:'memory://',rateLimits:false});
 try{
  const call=staffClient(app,db);assert.equal((await call('/analysis','POST',{filters,focus:'overview'})).status,401);
  const cookie=(await call('/admin/login','POST',{username:'dev',password:'1@345678'})).cookie;
  assert.equal((await call('/analysis','POST',{filters:{...filters,month:99},focus:'overview'},cookie)).status,400);
  assert.equal((await call('/analysis','POST',{filters,focus:'arbitrary prompt'},cookie)).status,400);
  const empty=await call('/analysis','POST',{filters,focus:'overview'},cookie);assert.equal(empty.status,200);assert.equal(empty.body.evidence.facts[0].count,0);
 }finally{await db.close();}
});
test('Analysis is rate limited per staff and still requires staff authentication in production',async()=>{
 const local=await createBackend({dataDir:'memory://'});
 try{
  const call=staffClient(local.app,local.db),cookie=(await call('/admin/login','POST',{username:'dev',password:'1@345678'})).cookie;
  for(let i=0;i<5;i++)assert.equal((await call('/analysis','POST',{filters,focus:'overview'},cookie)).status,200);
  assert.equal((await call('/analysis','POST',{filters,focus:'overview'},cookie)).status,429);
  const {app}=await createBackend({database:local.db,production:true,initialize:false,secret:'fixture-secret-not-for-production',origin:'http://127.0.0.1:5173',storage:{}});
  const prodCall=staffClient(app,local.db);
  assert.equal((await prodCall('/analysis','POST',{filters,focus:'overview'})).status,401);
  assert.equal((await prodCall('/analysis','POST',{filters,focus:'overview'},cookie)).status,200);
 }finally{await local.db.close();}
});
