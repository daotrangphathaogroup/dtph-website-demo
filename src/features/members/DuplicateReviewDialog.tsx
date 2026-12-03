'use client';
import {useState} from 'react';
import {Check, Trash2, UserRound} from 'lucide-react';
import type {Member} from '../../lib/types';
import {groupLabels} from '../../lib/types';
import type {RegistrationSchema} from '../../lib/registration';
import {displayValue,profileFieldLabel,profileVisibleFields} from '../../lib/registration';
import {memberProfileValues} from '../../lib/member-profile';
import Dialog from '../../components/ui/Dialog';
import {Button} from '../../components/ui/primitives';

type Match = {member: Member; reason: string};
const empty = (value: string) => ['', 'Chưa cập nhật', 'Không áp dụng', '—'].includes(value);
const priority = ['birthday','phone','relativePhone','parentName','address','addressNew','team'];
export default function DuplicateReviewDialog({current,matches,schemas,canEdit,onClose,onDiscard}:{
 current: Member; matches: Match[]; schemas: Record<Member['group'],RegistrationSchema>; canEdit: boolean;
 onClose: () => void; onDiscard: (candidate: Member,discard: 'candidate'|'pending') => Promise<void>;
}) {
 const [selected,setSelected]=useState<string|undefined>(matches[0]?.member.id);
 const [confirm,setConfirm]=useState<'candidate'|'pending'|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const match=matches.find(m=>m.member.id===selected)??matches[0];
 const candidate=match?.member;
 async function discard() {
  if(!candidate||!confirm||busy)return;
  setBusy(true);setError('');
  try{await onDiscard(candidate,confirm);setConfirm(null);setSelected(undefined);}catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 const left=memberProfileValues(current),right=candidate?memberProfileValues(candidate):{};
 const leftFields=profileVisibleFields(schemas[current.group]);
 const rightFields=candidate?profileVisibleFields(schemas[candidate.group]):[];
 const fields=[...new Map([...leftFields,...rightFields].filter(f=>f.type!=='image'&&!['id','name'].includes(f.key)).map(f=>[f.key,f])).values()];
 function value(member: Member,field: typeof fields[number],side: 'left'|'right') {
  if(!(side==='left'?leftFields:rightFields).some(f=>f.key===field.key))return 'Không áp dụng';
  return field.type==='member'?member.references?.[field.key]?.name??displayValue((side==='left'?left:right)[field.key],field):displayValue((side==='left'?left:right)[field.key],field);
 }
 const rows=candidate?fields.map(field=>({field,a:value(current,field,'left'),b:value(candidate,field,'right')})).sort((x,y)=>{
  const rank=(key:string)=>priority.includes(key)?priority.indexOf(key):priority.length;
  return rank(x.field.key)-rank(y.field.key);
 }):[];
 const removed=confirm==='pending'?current:candidate;
 return <Dialog title="Đối chiếu hồ sơ" onClose={onClose} busy={busy} className="duplicate-review-dialog">
  {candidate?<>
   <div className="duplicate-scroll" role="region" aria-label="Thông tin hai hồ sơ" tabIndex={0}>
    <table className="duplicate-profiles"><caption className="sr-only">Phiếu hiện tại bên trái, hồ sơ đối chiếu bên phải</caption>
     <thead><tr>{[current,candidate].map((m,i)=><th scope="col" key={m.id} data-discarding={confirm?(removed?.id===m.id?'true':'false'):undefined}>
      <div className="duplicate-profile-control">{i===0?<strong className="duplicate-column-label">Phiếu hiện tại</strong>:<label className="duplicate-selector">Đối chiếu với<select aria-label="Chọn hồ sơ đối chiếu" value={candidate.id} disabled={busy} onChange={e=>{setSelected(e.target.value);setConfirm(null);setError('');}}>{matches.map(({member})=><option key={member.id} value={member.id}>{member.name} · {member.id}</option>)}</select></label>}</div>
      <div className="duplicate-person">{m.avatar?<img src={m.avatar} alt="" width={48} height={64}/>:<span className="duplicate-avatar-empty" aria-hidden="true"><UserRound size={23}/></span>}<div><strong>{m.name}</strong><small>{groupLabels[m.group]}<span className="duplicate-record-code">{m.id}</span></small></div></div>
      {confirm&&<span className="duplicate-action-preview">{removed?.id===m.id?<><Trash2 size={13}/>Sẽ bỏ hồ sơ này</>:<><Check size={13}/>Giữ lại hồ sơ này</>}</span>}
     </th>)}</tr></thead>
     <tbody>{rows.map(({field,a,b})=>{
      const different=a!==b&&(!empty(a)||!empty(b));
      return <tr key={field.key} data-different={different||undefined}>{[a,b].map((text,i)=><td key={i} data-empty={empty(text)||undefined}><span className="duplicate-field-label">{profileFieldLabel(field)}</span><span className="duplicate-field-value">{text}</span></td>)}</tr>;
     })}</tbody>
    </table>
   </div>
   {canEdit&&(confirm?<div className="duplicate-confirm" role="group" aria-label="Xác nhận bỏ hồ sơ">
    <strong>Bỏ {confirm==='pending'?'phiếu hiện tại':'hồ sơ đối chiếu'} của {removed?.name} ({removed?.id})?</strong>
    <p>Thông tin vẫn được lưu trong hệ thống. Hồ sơ còn lại giữ nguyên.</p>
    <div className="form-actions"><Button variant="secondary" disabled={busy} onClick={()=>setConfirm(null)}>Hủy</Button><Button variant="danger" busy={busy} onClick={()=>void discard()}><Trash2 size={15} aria-hidden="true"/>Xác nhận bỏ hồ sơ</Button></div>
   </div>:<div className="duplicate-actions" aria-label="Bỏ hồ sơ">
    <Button variant="danger" onClick={()=>setConfirm('pending')}><Trash2 size={16} aria-hidden="true"/><span>Bỏ phiếu hiện tại</span></Button>
    <Button variant="danger" onClick={()=>setConfirm('candidate')}><Trash2 size={16} aria-hidden="true"/><span>Bỏ hồ sơ đối chiếu</span></Button>
   </div>)}
  </>:<p className="duplicate-no-match">Không còn hồ sơ có thể trùng. Đóng đối chiếu để tiếp tục xét duyệt.</p>}
  {error&&<p className="error duplicate-error" role="alert">{error}</p>}
 </Dialog>;
}
