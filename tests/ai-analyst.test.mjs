import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyzeWithProvider} from '../server/analysis.mjs';
import {analysisEvidence} from '../src/lib/analysis.ts';
import {emptyDashboardFilters} from '../src/lib/dashboard.ts';
test('Both providers receive the senior DA rules without changing data/privacy or output contract',async()=>{
 const evidence=analysisEvidence([],{...emptyDashboardFilters,group:'youth',ward:'Private filter value',year:'2026',month:12},'2026-12-10');
 assert.equal(evidence.asOf,'2026-12-10');assert.deepEqual(evidence.scope,{group:'youth',team:'all',age:'all',wardFiltered:true});assert.ok(!JSON.stringify(evidence).includes('Private filter value'));
 for(const provider of ['google','openrouter']){
  const result=await analyzeWithProvider(evidence,'overview',{provider,apiKey:'fixture-only',fetchImpl:async(_url,options)=>{
   const body=JSON.parse(options.body),prompt=provider==='google'?body.system_instruction:body.messages[0].content;
   for(const term of ['Senior Data Analyst','mẫu số','có thể chồng lấn','không có bảng chéo','không kết luận xu hướng','giả thuyết cần kiểm tra','proposal=null','cách kiểm tra kết quả','tiếng Việt đầy đủ dấu','tham chiếu [[fact]]'])assert.ok(prompt.includes(term),term);
   assert.ok(!prompt.includes('Private filter value'));
   const answer=JSON.stringify({summary:'Chưa có dữ liệu để kết luận.',findings:[],proposal:null});
   return Response.json(provider==='google'?{status:'completed',steps:[{type:'model_output',content:[{type:'text',text:answer}]}]}:{choices:[{finish_reason:'stop',message:{content:answer}}]});
  }});
  assert.equal(result.proposal,null);assert.equal(result.summary,'Chưa có dữ liệu để kết luận.');
 }
});
