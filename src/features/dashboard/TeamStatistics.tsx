'use client';
import {useId, useMemo} from 'react';
import type {Member, MemberGroup} from '../../lib/types';
import {groupLabels} from '../../lib/types';
import {teamStatistics} from '../../lib/dashboard';
import {teamOptionLabel} from '../../lib/areas';
import {teamColor} from './team-colors';

const format=(n:number)=>n.toLocaleString('vi-VN');
type Props={members:Member[];pending:Member[];scope?:MemberGroup;period:string;};
export default function TeamStatistics({members,pending,scope,period}:Props){
 const rows=useMemo(()=>teamStatistics(members,pending,[],scope),[members,pending,scope]);
 const id=useId();
 const groups:MemberGroup[]=scope?[scope]:['children','youth','congregation'];
 const largest=[...rows].sort((a,b)=>b.total-a.total)[0];
 const label=(team:string)=>team==='unknown'?'Chưa phân tổ':teamOptionLabel(team);
 return <section className={"team-stats-panel"} aria-labelledby={id}>
  <header className={"team-stats-heading"}><div><h2 id={id}>Thống kê theo tổ</h2><p>Hồ sơ đã duyệt · {period}</p></div><span className={"team-stats-total"}>{format(members.length)} <small>hồ sơ</small></span></header>
   <aside className="team-stats-summary team-stats-summary-row" aria-label="Tóm tắt theo tổ">
    <div><span>Tổ có nhiều hồ sơ nhất</span><strong>{members.length&&largest?label(largest.team):'—'}</strong><p>{members.length&&largest?`${format(largest.total)} hồ sơ · ${(largest.total/members.length*100).toLocaleString('vi-VN',{maximumFractionDigits:1})}% tổng số`:'Chưa có hồ sơ trong kỳ'}</p></div>
    <div><span>Chờ xét duyệt</span><strong>{format(pending.length)} <small>phiếu</small></strong><p>Tách riêng, chưa tính vào số hồ sơ đã duyệt.</p></div>
   </aside>
  <div className={"team-stats-tableWrap"}><table><caption className="sr-only">Số lượng hồ sơ theo tổ và chúng trong kỳ đã chọn</caption><thead><tr><th scope="col">Tổ sinh hoạt</th>{groups.map(group=><th scope="col" key={group}>{groupLabels[group]}</th>)}<th scope="col">Đã duyệt</th><th scope="col">Chờ duyệt</th><th scope="col">Tỷ trọng</th></tr></thead><tbody>{rows.map((row,i)=><tr key={row.team}><th scope="row"><i className={"team-stats-dot"} style={{background:teamColor(row.team)}}/>{label(row.team)}</th>{groups.map(group=><td key={group}>{format(row.groups[group])}</td>)}<td><strong>{format(row.total)}</strong></td><td>{format(row.pending)}</td><td><span className={"team-stats-share"}><i style={{width:`${members.length?row.total/members.length*100:0}%`,background:teamColor(row.team)}}/></span><span>{members.length?(row.total/members.length*100).toLocaleString('vi-VN',{maximumFractionDigits:1}):'0'}%</span></td></tr>)}</tbody><tfoot><tr><th scope="row">Tổng cộng</th>{groups.map(group=><td key={group}>{format(members.filter(m=>m.group===group).length)}</td>)}<td>{format(members.length)}</td><td>{format(pending.length)}</td><td>{members.length?'100%':'0%'}</td></tr></tfoot></table></div>
 </section>;
}
