import {Phone, UsersRound} from 'lucide-react';
import type {ManagementContact} from '../../lib/api';

export default function ManagementSidebar({contacts=[]}:{contacts?:ManagementContact[]}) {
 return <aside className="management-sidebar" aria-labelledby="management-sidebar-title">
  <header><span className="management-sidebar-icon" aria-hidden="true"><UsersRound size={18}/></span><h2 id="management-sidebar-title">Huynh đệ quản lý</h2></header>
  {contacts.length ? <ul className="management-contact-list">
   {contacts.map((contact,index)=><li key={`${contact.name}-${index}`} className="management-contact">
    <div className="management-contact-identity">
     <span className="management-contact-avatar" aria-hidden="true">{contact.name.trim().split(/\s+/).slice(-2).map(word=>word[0]).join('')}</span>
     <div><h3>{contact.name}</h3><p>{contact.dharmaName}</p></div>
    </div>
    <span className="management-contact-role">{contact.role}</span>
    <a className="management-contact-phone" href={`tel:${contact.phone}`} aria-label={`Gọi ${contact.name}: ${contact.phone}`}><Phone size={13} aria-hidden="true"/>{contact.phone.replace(/^(\d{4})(\d{3})(\d{3})$/,'$1.$2.$3')}</a>
   </li>)}
  </ul> : <div className="management-sidebar-empty"><p>Chưa có danh sách quản lý.</p></div>}
 </aside>;
}
