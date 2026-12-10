import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyzeWithProvider,analyzeWithFallback} from '../server/analysis.mjs';
const evidence={facts:[{id:'all',count:12},{id:'contact',count:3}]};
const valid={summary:'Có ba hồ sơ cần bổ sung thông tin.',findings:[{fact:'contact',explanation:'Nên xác minh số điện thoại.'}],proposal:{fact:'contact',title:'Rà soát thông tin liên hệ',reason:'Ba hồ sơ chưa có số điện thoại hợp lệ.',nextStep:'Mở danh sách để kiểm tra.'}};
const response=(provider,body)=>provider==='google'?Response.json({status:'completed',steps:[{type:'model_output',content:[{type:'text',text:JSON.stringify(body)}]}]}):Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(body)}}]});
test('Both providers reject unaccented Vietnamese in every user-facing response field',async()=>{
 const variants=[{...valid,summary:'Có ba ho so cần bổ sung.'},{...valid,summary:'Co ba ho so can bo sung thong tin.'},{...valid,findings:[{fact:'contact',explanation:'Nen xac minh so dien thoai.'}]},...['title','reason','nextStep'].map(field=>({...valid,proposal:{...valid.proposal,[field]:'Can ra soat thong tin lien he.'}}))];
 for(const provider of ['google','openrouter'])for(const body of variants)await assert.rejects(analyzeWithProvider(evidence,'overview',{provider,apiKey:'fixture-only',fetchImpl:async()=>response(provider,body)}),e=>e.code==='AI_LANGUAGE');
});
test('Vietnamese is normalized to NFC and technical names remain unchanged',async()=>{
 const result=await analyzeWithProvider(evidence,'overview',{apiKey:'fixture',fetchImpl:async(_url,options)=>{const body=JSON.parse(options.body);assert.match(body.system_instruction,/tiếng Việt đầy đủ dấu/);assert.match(body.response_format.schema.properties.summary.description,/tiếng Việt đầy đủ dấu/);return response('google',{...valid,summary:'OpenRouter và Google AI Studio hỗ trợ JSON Schema.'.normalize('NFD')});}});
 assert.equal(result.summary,'OpenRouter và Google AI Studio hỗ trợ JSON Schema.');
 const technical=await analyzeWithProvider(evidence,'overview',{apiKey:'fixture',fetchImpl:async()=>response('google',{summary:'Google AI Studio · gemini-4-hydrogen · API',findings:[]})});assert.match(technical.summary,/gemini-4-hydrogen/);
 const ascii=await analyzeWithProvider(evidence,'overview',{apiKey:'fixture',fetchImpl:async()=>response('google',{summary:'Anh Long mang hoa ra ga.',findings:[]})});assert.equal(ascii.summary,'Anh Long mang hoa ra ga.');
});
test('Single-provider accent failure retries once, while two providers use the existing fallback',async()=>{
 const config={primary:'google',apiKey:'fixture-google',model:'gemini-fixture',openrouterApiKey:'',openrouterModel:'vendor/model'};let calls=0;
 const corrected=await analyzeWithFallback(evidence,'overview',config,{fetchImpl:async()=>response('google',++calls===1?{...valid,summary:'Co ba ho so can bo sung thong tin.'}:valid)});assert.equal(corrected.summary,valid.summary);assert.equal(calls,2);
 calls=0;const fallback=await analyzeWithFallback(evidence,'overview',{...config,openrouterApiKey:'fixture-router'},{fetchImpl:async url=>{calls++;return response(url.includes('openrouter')?'openrouter':'google',url.includes('openrouter')?valid:{...valid,summary:'Co ba ho so.'});}});assert.equal(calls,2);assert.equal(fallback.provider,'openrouter');
 calls=0;await assert.rejects(analyzeWithFallback(evidence,'overview',config,{fetchImpl:async()=>{calls++;return response('google',{...valid,summary:'Co ba ho so.'});}}),e=>e.code==='AI_LANGUAGE');assert.equal(calls,2);
});
