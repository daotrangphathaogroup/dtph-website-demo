import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {createBackend} from '../server/backend.mjs';
import {staffClient} from './profile-fixtures.mjs';
import {validValues,memoryStorage} from './profile-fixtures.mjs';

test('Team group policy persists across registration, editing, imports and restricted runtime updates',async()=>{
 const {app,db}=await createBackend({dataDir:'memory://',rateLimits:false,storage:memoryStorage()});
 try{
  const call=staffClient(app,db);const dev=(await call('/admin/login','POST',{username:'dev',password:'1@345678'})).cookie;
  for(const [route,address,team,birthday] of [['auto','Trị An',4,'2015-01-01'],['youth','Tân Hạnh',5,'2000-01-01'],['children','Thị trấn Vĩnh An',1,'2015-01-01']]){
   const values=validValues({name:randomUUID(),address,team,birthday});
   const result=await call('/registrations/'+route,'POST',{values,requestId:randomUUID()});assert.equal(result.status,201,JSON.stringify(result.body));
   const row=(await db.query('SELECT "group",profile_data FROM members WHERE name=$1',[values.name])).rows[0];assert.equal(row.group,'congregation');assert.equal(row.profile_data.team,team);
  }
  const values=validValues({name:randomUUID()});assert.equal((await call('/registrations/youth','POST',{values,requestId:randomUUID()},dev)).status,201);
  const before=(await db.query('SELECT * FROM members WHERE name=$1',[values.name])).rows[0];
  const edit=await call('/members/'+before.id,'PATCH',{profileData:{team:4}},dev);assert.equal(edit.status,200);assert.equal(edit.body.member.group,'congregation');assert.equal(edit.body.member.team,4);
  assert.equal((await call('/members/'+before.id,'PATCH',{profileData:{team:99}},dev)).status,400);
  assert.equal((await call('/registrations/youth','POST',{values:{...values,team:5,notes:'forged'},requestId:randomUUID()})).status,400);
  // Simulate an old import, then verify the backfill changes only the group.
  await db.exec('DROP TRIGGER members_team_group ON members');
  await db.query('UPDATE members SET "group"=$2 WHERE id=$1',[before.id,'youth']);
  const legacy=(await db.query('SELECT * FROM members WHERE id=$1',[before.id])).rows[0];
  const sql=await readFile(new URL('../server/migrations/019_team_group.sql',import.meta.url),'utf8');await db.exec(sql);await db.exec(sql);
  const mapped=(await db.query('SELECT * FROM members WHERE id=$1',[before.id])).rows[0];assert.deepEqual(mapped,{...legacy,group:'congregation'});
  await db.exec('CREATE ROLE team_policy_runtime; GRANT SELECT ON members TO team_policy_runtime; GRANT UPDATE(profile_data) ON members TO team_policy_runtime; SET ROLE team_policy_runtime');
  await db.query('UPDATE members SET profile_data=jsonb_set(profile_data,\'{team}\',\'5\') WHERE id=$1',[before.id]);
  await db.exec('RESET ROLE');assert.equal((await db.query('SELECT "group" FROM members WHERE id=$1',[before.id])).rows[0].group,'congregation');
 }finally{await db.exec('RESET ROLE');await db.close();}
});
