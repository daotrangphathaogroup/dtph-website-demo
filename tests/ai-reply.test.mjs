import './tsx-hook.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement as h} from 'react';
import {renderToStaticMarkup as render} from 'react-dom/server';
const {default:AnalysisReply}=await import('../src/features/dashboard/AnalysisReply.tsx');
import {analyzeWithProvider} from '../server/analysis.mjs';
const data={model:'fixture',generatedAt:'2026-12-10',summary:'Có **3 hồ sơ** cần bổ sung SĐT tại [[contact]].',findings:[],proposal:{fact:'contact',title:'Bổ sung thông tin',reason:'Thuận tiện liên hệ.',nextStep:'Kiểm tra trước khi cập nhật.'},evidence:{facts:[{id:'contact',label:'SĐT cần xác minh',count:3}]}};
test('AI prose renders inline navigation references, bold text and plain proposal without statistic cards',()=>{
 const html=render(h(AnalysisReply,{data,scopeLabel:'Chúng thanh niên',disabled:false,onAction:()=>{}}));
 assert.match(html,/<strong>3 hồ sơ<\/strong>/);assert.match(html,/Chúng thanh niên \/ Thông tin liên lạc \/ SĐT/);assert.match(html,/Đề xuất: Bổ sung thông tin/);assert.ok(!html.includes('[[contact]]'));assert.ok(!html.includes('ai-chat-evidence'));assert.ok(!html.includes('ai-chat-proposal'));
 const stale=render(h(AnalysisReply,{data,scopeLabel:'Chúng thanh niên',disabled:true,onAction:()=>{}}));assert.match(stale,/<button[^>]*disabled=""/);
});
test('AI text never turns generated URLs or HTML into executable links',()=>{
 const html=render(h(AnalysisReply,{data:{...data,summary:'<img src=x onerror=alert(1)> [click](javascript:alert(1))'},scopeLabel:'Tổng quan',disabled:false,onAction:()=>{}}));
 assert.ok(!html.includes('<img'));assert.ok(!html.includes('href='));assert.ok(html.includes('&lt;img'));
});
test('Provider cannot generate references to arbitrary paths or actions',async()=>{
 const call=body=>analyzeWithProvider(data.evidence,'overview',{apiKey:'fixture',fetchImpl:async(_url,options)=>{const request=JSON.parse(options.body);assert.match(request.system_instruction,/tham chiếu \[\[fact\]\]/);return Response.json({status:'completed',steps:[{type:'model_output',content:[{type:'text',text:JSON.stringify(body)}]}]});}});
 const result=await call(data);assert.match(result.summary,/\[\[contact\]\]/);
 await assert.rejects(call({...data,summary:'Hãy xem [[delete-all]] để thao tác.'}),e=>e.status===502);
});
