'use client';
import {useState} from 'react';
import type {Member} from '../../lib/types';
import {groupLabels} from '../../lib/types';
import type {RegistrationSchema} from '../../lib/registration';
import {displayValue,profileFieldLabel,profileVisibleFields} from '../../lib/registration';
import {memberProfileValues} from '../../lib/member-profile';
import {initials} from '../../lib/utils';
import Dialog from '../../components/ui/Dialog';
import {Badge,Button} from '../../components/ui/primitives';

type Match = {member: Member; reason: string};
export default function DuplicateReviewDialog({current,matches,schemas,canEdit,onClose,onDiscard,onApprove}:{
 current: Member; matches: Match[]; schemas: Record<Member['group'],RegistrationSchema>; canEdit: boolean;
 onClose: () => void; onDiscard: (candidate: Member,discard: 'candidate'|'pending') => Promise<void>; onApprove: () => void;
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
 const rows=[...new Map([...leftFields,...rightFields].filter(f=>f.type!=='image'&&f.key!=='name').map(f=>[f.key,f])).values()];
 function value(member: Member,field: typeof rows[number],side: 'left'|'right') {
  if(!(side==='left'?leftFields:rightFields).some(f=>f.key===field.key))return 'Không áp dụng';
  return field.type==='member'?member.references?.[field.key]?.name??displayValue((side==='left'?left:right)[field.key],field):displayValue((side==='left'?left:right)[field.key],field);
 }
 return <Dialog title="Đối chiếu hồ sơ" description="Kiểm tra thông tin trước khi quyết định giữ hoặc bỏ một hồ sơ." onClose={onClose} busy={busy} className="duplicate-review-dialog">
  {!!matches.length&&<nav className="duplicate-candidates" aria-label="Hồ sơ có thể trùng">
   {matches.map(({member},i)=><button type="button" key={member.id} aria-pressed={candidate?.id===member.id} disabled={busy} onClick={()=>{setSelected(member.id);setConfirm(null);setError('');}}>{i+1}. {member.name} <small>{member.id}</small></button>)}
  </nav>}
  {candidate?<>
   <p className="duplicate-reason">{match.reason}. Các ô có nền xanh là thông tin khác nhau.</p>
   <div className="duplicate-comparison">
    <table><caption className="sr-only">So sánh phiếu đang chờ duyệt với hồ sơ có thể trùng</caption>
     <thead><tr><th scope="col">Thông tin</th>{[current,candidate].map((m,i)=><th scope="col" key={m.id}>
      <Badge tone={i===0?'gold':'blue'}>{i===0?'Phiếu đang xét duyệt':m.registrationStatus==='pending'?'Phiếu chờ duyệt khác':'Hồ sơ trước đó'}</Badge>
      <div className="duplicate-person">{m.avatar?<img src={m.avatar} alt="" width={42} height={56}/>:<span className="duplicate-initials">{initials(m.name)}</span>}<div><strong>{m.name}</strong><small>{groupLabels[m.group]}</small><small>{m.id}</small></div></div>
     </th>)}</tr></thead>
     <tbody>{rows.map(field=>{
      const a=value(current,field,'left'),b=value(candidate,field,'right');
      return <tr key={field.key} data-different={a!==b||undefined}><th scope="row">{profileFieldLabel(field)}</th><td>{a}</td><td>{b}</td></tr>;
     })}</tbody>
    </table>
   </div>
   {canEdit&&<div className="duplicate-resolution">
    {confirm?<div role="group" aria-label="Xác nhận bỏ hồ sơ">
     <p>Bỏ <strong>{confirm==='pending'?'phiếu đang xét duyệt':'hồ sơ đối chiếu'} · {confirm==='pending'?current.id:candidate.id}</strong> của <strong>{confirm==='pending'?current.name:candidate.name}</strong>?</p>
     <p>Hồ sơ được bỏ khỏi danh sách hoạt động, thông tin vẫn được lưu lại. Hồ sơ còn lại giữ nguyên; phiếu chờ duyệt vẫn cần được duyệt riêng.</p>
     <div className="form-actions"><Button variant="secondary" disabled={busy} onClick={()=>setConfirm(null)}>Hủy</Button><Button variant="danger" busy={busy} onClick={()=>void discard()}>Xác nhận bỏ hồ sơ</Button></div>
    </div>:<>
     <p>Chọn hồ sơ cần bỏ sau khi đối chiếu. Thông tin không được tự gộp.</p>
     <div className="form-actions"><Button variant="secondary" onClick={()=>setConfirm('candidate')}>Bỏ hồ sơ đối chiếu · {candidate.id}</Button><Button variant="danger" onClick={()=>setConfirm('pending')}>Bỏ phiếu đang xét duyệt</Button></div>
    </>}
   </div>}
  </>:<p>Không còn hồ sơ có thể trùng. Bạn có thể tiếp tục xét duyệt.</p>}
  {error&&<p className="error" role="alert">{error}</p>}
  <footer className="form-actions"><Button variant="secondary" disabled={busy} onClick={onClose}>Đóng đối chiếu</Button>{canEdit&&!confirm&&<Button disabled={busy} onClick={onApprove}>{candidate?'Giữ cả hai, duyệt phiếu mới':'Duyệt phiếu mới'}</Button>}</footer>
 </Dialog>;
}
