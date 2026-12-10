import {test} from 'node:test';
import assert from 'node:assert/strict';
import {memberTeam,filterDashboard,emptyDashboardFilters,teamStatistics} from '../src/lib/dashboard.ts';
import {filterOperations,emptyOperationFilters,operationsReport} from '../src/lib/operations.ts';
const person=(id,team,group='congregation')=>({id,name:id,group,registrationStatus:'approved',submittedAt:'2026-12-01T05:00:00Z',profileData:{team,address:'Trị An'}});
test('Imported padded team codes do not crash statistics and match their team filter',()=>{
 const people=[person('padded','04'),person('spaced',' 5 '),person('normal',1)];
 assert.doesNotThrow(()=>teamStatistics(people,[],people));
 assert.equal(memberTeam(people[0]),'4');assert.equal(memberTeam(people[1]),'5');
 assert.deepEqual(filterDashboard(people,{...emptyDashboardFilters,team:'4'}).map(m=>m.id),['padded']);
 assert.equal(teamStatistics(people,[],people).find(row=>row.team==='4').total,1);
});
test('Unknown-team filters reconcile to the unknown team count across dashboard and operations',()=>{
 const people=[person('zero',0),person('invalid',99),person('missing',''),person('wrong-group',4,'children'),person('normal',2)];
 const expected=['zero','invalid','missing','wrong-group'];
 const dashboard=filterDashboard(people,{...emptyDashboardFilters,team:'unknown'}).map(m=>m.id);
 assert.deepEqual(dashboard,expected);
 assert.deepEqual(filterOperations(people,{...emptyOperationFilters,team:'unknown'}).map(m=>m.id),expected);
 assert.equal(operationsReport(people,people,'2026-12-10').counts.team,4);
 assert.equal(teamStatistics(people,[],people).find(row=>row.team==='unknown').total,4);
});
