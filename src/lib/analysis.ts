import type {Member} from './types';
import {ageBands,filterDashboard,memberAge,memberTeam,monthlyRegistrations,registrationDate,todayInVietnam} from './dashboard.ts';
import type {DashboardFilters} from './dashboard';
import {contactIssue} from './operations.ts';
export const analysisLabels = {all:'Tất cả hồ sơ',contact:'SĐT cần bổ sung hoặc xác minh',birthday:'Chưa có ngày sinh đầy đủ',team:'Chưa phân tổ',pending:'Đăng ký chờ duyệt'};
export type AnalysisAction = keyof typeof analysisLabels;
export const analysisFocus = {overview:'Tóm tắt tình hình',quality:'Thông tin cần bổ sung',distribution:'Phân bố và đăng ký'};
export type AnalysisFocus = keyof typeof analysisFocus;
export function matchesAnalysis(member:Member,action:AnalysisAction){
  return action==='all'||(action==='contact'?Boolean(contactIssue(member)):action==='birthday'?memberAge(member)===null:action==='team'?!memberTeam(member):member.registrationStatus==='pending');
}
export function validateAnalysisFilters(value:unknown):DashboardFilters {
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Bộ lọc không hợp lệ.');
  const v=value as Record<string,unknown>;
  if(Object.keys(v).some(k=>!['group','team','ward','age','year','month'].includes(k))||!['all','children','youth','congregation'].includes(String(v.group))||!['all','unknown','1','2','3','4','5'].includes(String(v.team))||typeof v.ward!=='string'||v.ward.length>100||!['all',...ageBands.map(x=>x.key)].includes(String(v.age))||typeof v.year!=='string'||!(v.year==='all'||/^\d{4}$/.test(v.year))||!(v.month===null||Number.isInteger(v.month)&&Number(v.month)>=1&&Number(v.month)<=12))throw new Error('Bộ lọc không hợp lệ.');
  return v as DashboardFilters;
}
export function analysisEvidence(members:Member[],filters:DashboardFilters,today=todayInVietnam()){
  const selected=filterDashboard(members,filters,undefined,today),approved=selected.filter(m=>m.registrationStatus==='approved'),pending=selected.filter(m=>m.registrationStatus==='pending');
  const facts=(['all','pending','contact','birthday','team'] as AnalysisAction[]).map(id=>({id,label:analysisLabels[id],count:id==='pending'?pending.length:approved.filter(m=>matchesAnalysis(m,id)).length}));
  return {asOf:today,scope:{group:filters.group,team:filters.team,age:filters.age,wardFiltered:filters.ward!=='all'},period:{year:filters.year,month:filters.month},facts,groups:['children','youth','congregation'].map(group=>({group,profiles:approved.filter(m=>m.group===group).length,pending:pending.filter(m=>m.group===group).length})),teams:[...['1','2','3','4','5'],'unknown'].map(team=>({team,profiles:approved.filter(m=>(memberTeam(m)||'unknown')===team).length})),monthly:{profiles:monthlyRegistrations(approved),registrations:monthlyRegistrations([...approved,...pending])},undated:selected.filter(m=>!registrationDate(m)).length};
}
export type AnalysisResult={provider?:'google'|'openrouter';fallbackUsed?:boolean;proposal?:{fact:AnalysisAction;title:string;reason:string;nextStep:string}|null;model:string;generatedAt:string;evidence:ReturnType<typeof analysisEvidence>;summary:string;findings:{fact:AnalysisAction;explanation:string}[]};
