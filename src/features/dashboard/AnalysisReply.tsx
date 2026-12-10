import {Fragment} from 'react';
import {ArrowUpRight} from 'lucide-react';
import type {AnalysisAction,AnalysisResult} from '../../lib/analysis';
import {analysisLabels} from '../../lib/analysis';
const locations:Record<AnalysisAction,string>={all:'Danh sách hồ sơ',contact:'Thông tin liên lạc / SĐT',birthday:'Thông tin cơ bản / Ngày sinh',team:'Khu vực / Tổ',pending:'Đăng ký / Chờ duyệt'};
export default function AnalysisReply({data,scopeLabel,disabled,onAction}:{data:AnalysisResult;scopeLabel:string;disabled:boolean;onAction:(action:AnalysisAction)=>void}){
 function reference(action:AnalysisAction){
  const fact=data.evidence.facts.find(item=>item.id===action);if(!fact)return null;
  return <button type="button" className="ai-chat-reference" disabled={disabled||!fact.count} onClick={()=>onAction(action)} title={`Mở danh sách: ${analysisLabels[action]}`}><span>{scopeLabel} / {locations[action]}</span><b>{fact.count.toLocaleString('vi-VN')}</b><ArrowUpRight size={12} aria-hidden="true"/></button>;
 }
 function text(value:string){
  return value.split(/(\[\[(?:all|contact|birthday|team|pending)\]\]|\*\*[^*\n]+\*\*)/g).map((part,index)=>
   <Fragment key={index}>{part.startsWith('[[')&&part.endsWith(']]')?reference(part.slice(2,-2) as AnalysisAction):part.startsWith('**')&&part.endsWith('**')?<strong>{text(part.slice(2,-2))}</strong>:part}</Fragment>);
 }
 function referenced(value:string,action:AnalysisAction){return <>{text(value)}{!value.includes(`[[${action}]]`)&&<> {reference(action)}</>}</>;}
 return <div className="ai-chat-prose">
  <p>{text(data.summary)}</p>
  {data.findings.map(finding=><p key={finding.fact}>{referenced(finding.explanation,finding.fact)}</p>)}
  {data.proposal&&<p className="ai-chat-suggestion"><strong>Đề xuất: {text(data.proposal.title)}.</strong>{' '}{text(data.proposal.reason)}{' '}{referenced(data.proposal.nextStep,data.proposal.fact)}</p>}
 </div>;
}
