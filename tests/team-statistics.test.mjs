import {test} from 'node:test';
import assert from 'node:assert/strict';
import {teamStatistics,filterDashboard,emptyDashboardFilters} from '../src/lib/dashboard.ts';
import {groupForTeam} from '../src/lib/areas.ts';
import {registrationGroup,intakeStepError,intakeValues} from '../src/lib/registration-flow.ts';
import {transitionReview} from '../src/lib/operations.ts';
const person=(team,group='congregation',submittedAt='2026-02-01T04:00:00Z')=>({id:String(team)+group,group,submittedAt,profileData:{team,address:'Tân Hạnh',birthday:'2000-01-01'}});
test('Vĩnh Cửu teams override age and retain the rule when assigned manually',()=>{
 for(const group of ['children','youth','congregation']){
  for(const team of [4,'4',5,'5','04',' 5 '])assert.equal(groupForTeam(group,'Tân Hạnh',team),'congregation');
  for(const area of ['Trị An','Thị trấn Vĩnh An'])assert.equal(groupForTeam(group,area,1),'congregation');
  assert.equal(groupForTeam(group,'Tân Hạnh',1),group);
 }
 assert.equal(registrationGroup('2015-01-01','2026-12-09','Trị An',4),'congregation');
 assert.equal(registrationGroup('2000-01-01','2026-12-09','Tân Hạnh',5),'congregation');
 assert.equal(registrationGroup('','2026-12-09','Trị An',4),null);
 assert.equal(transitionReview(person(4),'2026-12-09'),'');
 assert.equal(intakeStepError(1,{birthday:'2015-01-01',address:'Trị An',team:4},'2026-12-09'),'');
 assert.ok(intakeStepError(2,{birthday:'2015-01-01',address:'Trị An',team:4,phone:''},'2026-12-09'));
 assert.equal('relativePhone' in intakeValues({relativePhone:'0901234567'},'congregation'),false);
});
test('Team totals reconcile, distinguish pending and retain undated/unknown team profiles',()=>{
 const people=[person(1,'children'),person(1,'youth'),person(4),person(5),person('', 'youth','')];
 const pending=[person(4),person(2,'youth')];
 const rows=teamStatistics(people,pending,people);
 assert.equal(rows.reduce((n,r)=>n+r.total,0),5);assert.equal(rows.reduce((n,r)=>n+r.pending,0),2);
 assert.deepEqual(rows[0].groups,{children:1,youth:1,congregation:0});assert.equal(rows[0].months[1],2);
 assert.equal(rows.find(r=>r.team==='unknown').undated,1);
 assert.equal(rows.reduce((n,r)=>n+r.months.reduce((a,b)=>a+b,0),0),4);
 const filtered=filterDashboard(people,{...emptyDashboardFilters,year:'2026',month:2,team:'4'});
 assert.equal(teamStatistics(filtered,[],filtered).find(r=>r.team==='4').total,1);
 assert.deepEqual(teamStatistics([],[],[],'children').map(r=>r.team),['1','2','3']);
 assert.ok(teamStatistics([],[],[]).every(r=>r.total===0&&r.months.every(n=>n===0)));
});
