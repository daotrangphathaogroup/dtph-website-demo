import {test} from 'node:test';
import assert from 'node:assert/strict';
import {monthlyTeamSeries} from '../src/lib/dashboard.ts';
const member=(id,team,group='youth',date='2026-02-01T05:00:00Z')=>({id,name:id,group,submittedAt:date,joined:'',profileData:{team}});
test('Monthly team series separates all teams and registrations from approved profiles',()=>{
 const rows=monthlyTeamSeries([member('a',1),member('b',1),member('c',2)],[member('pending',3)],'youth');
 assert.deepEqual(rows.map(r=>r.key),['1','2','3']);
 assert.deepEqual(rows.map(r=>r.profiles[1]),[2,1,0]);assert.deepEqual(rows.map(r=>r.registrations[1]),[2,1,1]);
 assert.equal(rows.reduce((n,r)=>n+r.profiles.reduce((a,b)=>a+b,0),0),3);
 assert.equal(rows.reduce((n,r)=>n+r.registrations.reduce((a,b)=>a+b,0),0),4);
});
test('Monthly team series honors scope, selected team, padded IDs and missing dates',()=>{
 const people=[member('legacy','04','congregation'),member('other',2),member('unknown',0,'congregation'),member('undated',5,'congregation','')];
 const selected=monthlyTeamSeries(people,[],'congregation','4');assert.equal(selected.length,1);assert.equal(selected[0].key,'4');assert.equal(selected[0].profiles[1],1);
 const rows=monthlyTeamSeries(people,[],'congregation');assert.equal(rows.find(r=>r.key==='2').profiles[1],0);assert.equal(rows.find(r=>r.key==='unknown').profiles[1],1);assert.equal(rows.find(r=>r.key==='5').profiles.reduce((a,b)=>a+b,0),0);
 assert.deepEqual(monthlyTeamSeries([],[],'children','unknown').map(r=>r.key),['unknown']);
 assert.ok(monthlyTeamSeries([],[],'children').every(r=>r.registrations.every(n=>n===0)&&r.profiles.every(n=>n===0)));
});
