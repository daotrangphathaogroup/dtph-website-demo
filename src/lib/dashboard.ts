import {currentWard,teamsForGroup} from './areas.ts';
import type {Member,MemberGroup} from './types';
export type AgeBand='0to14'|'15to40'|'41to100'|'unknown'|'outside';
export const ageBands:{key:AgeBand;label:string}[]=[{key:'0to14',label:'0–14 tuổi'},{key:'15to40',label:'15–40 tuổi'},{key:'41to100',label:'41–100 tuổi'},{key:'unknown',label:'Chưa có ngày sinh'},{key:'outside',label:'Ngoài khoảng 0–100 tuổi'}];
export type DashboardFilters={group:MemberGroup|'all';ward:string;team:string;age:AgeBand|'all';year:string;month:number|null};
export const emptyDashboardFilters:DashboardFilters={group:'all',ward:'all',team:'all',age:'all',year:'all',month:null};
const vietnamDate = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Ho_Chi_Minh'});
export function todayInVietnam(){return vietnamDate.format(new Date());}
export function memberAge(member:Member,today=todayInVietnam()):number|null{
 const birth=String(member.profileData?.birthday??member.birthday??'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(birth)||birth>today||Number.isNaN(Date.parse(birth))||new Date(birth).toISOString().slice(0,10)!==birth)return null;
 const age=Number(today.slice(0,4))-Number(birth.slice(0,4))-(today.slice(5)<birth.slice(5)?1:0);return age>=0?age:null;
}
export function ageBand(age:number|null):AgeBand{return age===null?'unknown':!Number.isFinite(age)||age<0||age>100?'outside':age<=14?'0to14':age<=40?'15to40':'41to100';}
export function registrationDate(member:Member):string{
 if(member.submittedAt){const date=new Date(member.submittedAt);if(!Number.isNaN(date.valueOf()))return vietnamDate.format(date);}
 return /^\d{4}-\d{2}-\d{2}$/.test(member.joined??'')?member.joined:'';
}
export function memberWard(member:Member){return currentWard(member.profileData?.address??member.address);}
export function memberTeam(member:Member){
 const raw=member.profileData?.team??member.team??'';
 if(typeof raw!=='string'&&typeof raw!=='number')return '';
 const team=Number(raw);
 return teamsForGroup(member.group).some(value=>value===team)?String(team):'';
}
export function filterDashboard(members:Member[],filters:DashboardFilters,scope?:MemberGroup,today=todayInVietnam()):Member[]{
 return members.filter(m=>{
  const date=registrationDate(m);
  return (!scope||m.group===scope)&&(filters.group==='all'||m.group===filters.group)&&(filters.ward==='all'||(filters.ward==='unknown'?!memberWard(m):memberWard(m)===filters.ward))&&(filters.team==='all'||(filters.team==='unknown'?!memberTeam(m):memberTeam(m)===filters.team))&&(filters.age==='all'||ageBand(memberAge(m,today))===filters.age)&&(filters.year==='all'||date.slice(0,4)===filters.year)&&(filters.month===null||Number(date.slice(5,7))===filters.month);
 });
}
export type Distribution={label:string;count:number};
export function distribution(members:Member[],dimension:'ward'|'age'|'gender',today=todayInVietnam()):Distribution[]{
 if(dimension==='age')return ageBands.map(b=>({label:b.label,count:members.filter(m=>ageBand(memberAge(m,today))===b.key).length}));
 const counts=new Map<string,number>();for(const member of members){const label=dimension==='ward'?memberWard(member)||'Chưa có phường':String(member.profileData?.gender??'')||'Chưa có giới tính';counts.set(label,(counts.get(label)??0)+1);}
 return [...counts].map(([label,count])=>({label,count})).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,'vi'));
}
export function monthlyRegistrations(members:Member[]):number[]{const counts=Array<number>(12).fill(0);for(const member of members){const month=Number(registrationDate(member).slice(5,7));if(month>=1&&month<=12)counts[month-1]++;}return counts;}

/** Current approved profiles and recorded registrations, never inferred attendance. */
export function teamStatistics(members:Member[],pending:Member[],timeline:Member[],scope?:MemberGroup){
 const teams=scope==='children'||scope==='youth'?[1,2,3]:[1,2,3,4,5];
 const key=(m:Member)=>teams.includes(Number(memberTeam(m)))?memberTeam(m):'unknown';
 const rows=[...teams.map(String),'unknown'].map(team=>({team,
  total:members.filter(m=>key(m)===team).length,
  pending:pending.filter(m=>key(m)===team).length,
  groups:{children:0,youth:0,congregation:0},months:Array<number>(12).fill(0),undated:0,
 }));
 const byTeam=new Map(rows.map(row=>[row.team,row]));
 for(const member of members)byTeam.get(key(member))!.groups[member.group]++;
 for(const member of timeline){const row=byTeam.get(key(member))!;const month=Number(registrationDate(member).slice(5,7));if(month>=1&&month<=12)row.months[month-1]++;else row.undated++;}
 return rows.filter(row=>row.team!=='unknown'||row.total||row.pending||row.months.some(Boolean)||row.undated);
}

export type MonthlyTeamSeries={key:string;label:string;profiles:number[];registrations:number[]};
export function monthlyTeamSeries(members:Member[],pending:Member[],scope?:MemberGroup,team='all'):MonthlyTeamSeries[]{
 const scoped=(items:Member[])=>scope?items.filter(member=>member.group===scope):items;
 const approved=scoped(members),waiting=scoped(pending);
 const keys=teamsForGroup(scope).map(String);
 if([...approved,...waiting].some(member=>!memberTeam(member))||team==='unknown')keys.push('unknown');
 const rows=keys.filter(key=>team==='all'||key===team).map(key=>({key,label:key==='unknown'?'Chưa phân tổ':`Tổ ${key}`,profiles:Array<number>(12).fill(0),registrations:Array<number>(12).fill(0)}));
 const byTeam=new Map(rows.map(row=>[row.key,row]));
 for(const [items,isApproved] of [[approved,true],[waiting,false]] as const)for(const member of items){
  const row=byTeam.get(memberTeam(member)||'unknown'),month=Number(registrationDate(member).slice(5,7))-1;
  if(!row||month<0||month>11||!Number.isInteger(month))continue;
  row.registrations[month]++;if(isApproved)row.profiles[month]++;
 }
 return rows;
}
