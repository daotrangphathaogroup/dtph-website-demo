'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowUpRight,LoaderCircle,SendHorizontal,ShieldCheck,Sparkles,Trash2} from 'lucide-react';
import AnalysisReply from './AnalysisReply';
import Dialog from '../../components/ui/Dialog';
import {Button} from '../../components/ui/primitives';
import {api} from '../../lib/api';
import {ageBands} from '../../lib/dashboard';
import type {DashboardFilters} from '../../lib/dashboard';
import type {AnalysisAction,AnalysisResult} from '../../lib/analysis';
type Message={id:number;role:'user';text:string;key:string}|{id:number;role:'assistant';data:AnalysisResult;key:string;scopeLabel:string};
const prompts=['Phân tích tình hình và đề xuất việc nên làm','Những thông tin nào cần bổ sung trước?','Phân bố hồ sơ giữa các tổ có gì đáng chú ý?'];
export default function AnalysisChat({filters,version,scopeLabel,onAction,open,onClose}:{filters:DashboardFilters;version:string;scopeLabel:string;onAction:(action:AnalysisAction)=>void;open:boolean;onClose:()=>void}){
 const [messages,setMessages]=useState<Message[]>([]),[question,setQuestion]=useState(''),[loading,setLoading]=useState(false),[error,setError]=useState(''),[lastQuestion,setLastQuestion]=useState('');
 const request=useRef<AbortController|null>(null),sequence=useRef(0),end=useRef<HTMLDivElement>(null),key=JSON.stringify([filters,version]);
 useEffect(()=>()=>request.current?.abort(),[]);
 useEffect(()=>{request.current?.abort();setLoading(false);setError('');},[key]);
 useEffect(()=>{if(open)end.current?.scrollIntoView({block:'end',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});},[messages,loading,open]);
 async function ask(text:string,retry=false){
  const value=text.trim();if(!value||value.length>600||loading)return;
  request.current?.abort();const controller=new AbortController();request.current=controller;setLoading(true);setError('');setLastQuestion(value);setQuestion('');
  const history=messages.filter(m=>m.key===key).slice(-8).map(m=>({role:m.role,text:m.role==='user'?m.text:m.data.summary}));
  if(retry&&history.at(-1)?.role==='user'&&history.at(-1)?.text===value)history.pop();
  if(!retry){const id=++sequence.current;setMessages(old=>[...old.slice(-29),{id,role:'user',text:value,key}]);}
  try{const data=await api<AnalysisResult>('/analysis','POST',{filters,focus:'overview',chat:{question:value,history}},controller.signal);if(!controller.signal.aborted){const id=++sequence.current;setMessages(old=>[...old.slice(-29),{id,role:'assistant',data,key,scopeLabel}]);}}
  catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Không thể nhận phản hồi.');}
  finally{if(!controller.signal.aborted)setLoading(false);}
 }
 function stop(){request.current?.abort();setLoading(false);setError('Đã dừng chờ phản hồi. Bạn có thể gửi lại câu hỏi.');}
 function close(){if(loading)stop();else request.current?.abort();onClose();}
 function action(value:AnalysisAction){onAction(value);close();}
 if(!open)return null;
 return <Dialog title="Trợ lý dữ liệu AI" description="Google / OpenRouter · Bản thử local" className="analysis-drawer ai-chat-drawer" onClose={close}>
  <div className="ai-chat-top"><div className="analysis-scope"><small>Đang phân tích</small><strong>{scopeLabel}</strong><span>{filters.team==='all'?'Tất cả tổ':filters.team==='unknown'?'Chưa phân tổ':`Tổ ${filters.team}`} · {filters.year==='all'?'Tất cả năm':`Năm ${filters.year}`}{filters.month?` · Tháng ${filters.month}`:''}</span>{filters.age!=='all'&&<small>{ageBands.find(b=>b.key===filters.age)?.label}</small>}{filters.ward!=='all'&&<small>{filters.ward==='unknown'?'Chưa có khu vực':filters.ward}</small>}</div>
  <Button variant="ghost" disabled={!messages.length||loading} onClick={()=>{setMessages([]);setError('');setLastQuestion('');}}><Trash2 size={13}/>Cuộc trò chuyện mới</Button></div>
  <div className="ai-chat-log" role="log" aria-label="Cuộc trò chuyện AI" aria-live="polite" aria-relevant="additions">
   {!messages.length&&<div className="ai-chat-welcome"><span><Sparkles size={24}/></span><h3>Bạn muốn hiểu điều gì từ dữ liệu?</h3><p>Hỏi về số hồ sơ, đăng ký, phân bố theo tổ hoặc những thông tin cần bổ sung.</p><div className="ai-chat-prompts">{prompts.map(text=><button type="button" key={text} onClick={()=>void ask(text)} disabled={loading}>{text}<ArrowUpRight size={14}/></button>)}</div></div>}
   {messages.map(message=>message.role==='user'?<div className="ai-chat-user" key={message.id}>{message.text}</div>:<article className="ai-chat-response" key={message.id} data-stale={message.key!==key||undefined}>
    <header><Sparkles size={14}/><strong>Phân tích dữ liệu</strong><time dateTime={message.data.generatedAt}>{new Date(message.data.generatedAt).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})}</time></header>
    {message.key!==key&&<p className="ai-chat-stale">Kết quả thuộc phạm vi hoặc lần cập nhật trước. Hãy hỏi lại để dùng dữ liệu hiện tại.</p>}
    <AnalysisReply data={message.data} scopeLabel={message.scopeLabel} disabled={message.key!==key||loading} onAction={action}/>
    <small className="ai-chat-source">{message.data.evidence.facts.find(f=>f.id==='all')?.count??0} hồ sơ · {message.data.evidence.facts.find(f=>f.id==='pending')?.count??0} chờ duyệt · {message.data.provider==='openrouter'?'OpenRouter':message.data.provider==='google'?'Google':''} {message.data.model||'Số liệu hệ thống'}{message.data.fallbackUsed?' · Đã chuyển sang dịch vụ dự phòng':''}</small>
   </article>)}
   {loading&&<div className="ai-chat-loading" role="status"><LoaderCircle size={16} className="analysis-spin"/>Đang đọc số liệu và soạn trả lời…</div>}
   {error&&<div className="analysis-error" role="alert">{error}{lastQuestion&&<Button variant="ghost" disabled={loading} onClick={()=>void ask(lastQuestion,true)}>Gửi lại câu hỏi</Button>}</div>}
   <div ref={end}/>
  </div>
  <form className="ai-chat-composer" onSubmit={e=>{e.preventDefault();void ask(question);}}>
   <label htmlFor="ai-chat-question" className="sr-only">Câu hỏi cho AI</label><div><textarea id="ai-chat-question" value={question} onChange={e=>setQuestion(e.target.value)} maxLength={600} placeholder="Hỏi về dữ liệu đang xem…" rows={2} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void ask(question);}}}/><Button type={loading?'button':'submit'} disabled={!loading&&!question.trim()} onClick={loading?stop:undefined} aria-label={loading?'Dừng chờ phản hồi':'Gửi câu hỏi'}>{loading?'Dừng':<SendHorizontal size={18}/>}</Button></div>
   <small><ShieldCheck size={12}/>Câu hỏi được gửi tới dịch vụ AI đã cấu hình. Tránh nhập thông tin cá nhân. AI có thể sai; không tự sửa dữ liệu.</small>
  </form>
 </Dialog>;
}
