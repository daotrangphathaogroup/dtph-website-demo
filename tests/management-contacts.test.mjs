import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBackend} from '../server/backend.mjs';
import {staffClient} from './profile-fixtures.mjs';

test('Management contact configuration is returned only to signed-in staff and malformed config is safe',async()=>{
 const {app,db}=await createBackend({dataDir:'memory://',rateLimits:false});
 try{
  const contacts=[{name:'Quản lý thử',dharmaName:'Pháp danh thử',role:'Thủ lĩnh',phone:'0901234567'}];
  await db.query("INSERT INTO app_meta(key,value) VALUES ('management_contacts',$1)",[JSON.stringify([{...contacts[0],privateNote:'Do not expose'}, {name:'Invalid'}])]);
  const call=staffClient(app,db);
  const anonymous=await call('/bootstrap');assert.equal(anonymous.body.managementContacts,undefined);assert.ok(!JSON.stringify(anonymous.body).includes(contacts[0].phone));
  const dev=(await call('/admin/login','POST',{username:'dev',password:'1@345678'})).cookie;
  assert.deepEqual((await call('/bootstrap','GET',undefined,dev)).body.managementContacts,contacts);
  await call('/admin/accounts','POST',{username:'contactviewer',password:'TestOnly@123',role:'manager'},dev);
  const manager=(await call('/admin/login','POST',{username:'contactviewer',password:'TestOnly@123'})).cookie;
  assert.deepEqual((await call('/bootstrap','GET',undefined,manager)).body.managementContacts,contacts);
  await db.query("UPDATE app_meta SET value='invalid json' WHERE key='management_contacts'");
  const malformed=await call('/bootstrap','GET',undefined,dev);assert.equal(malformed.status,200);assert.deepEqual(malformed.body.managementContacts,[]);
 }finally{await db.close();}
});

test('Runtime directory view exposes only contacts while metadata remains private',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {app,db}=await createBackend({dataDir:'memory://',rateLimits:false});
 try{
  await db.query("INSERT INTO app_meta(key,value) VALUES ('management_contacts','[]'),('private_config_test','must stay private')");
  await db.exec('CREATE ROLE dtph_runtime');
  await db.exec(await readFile(new URL('../server/migrations/020_management_directory.sql',import.meta.url),'utf8'));
  await db.exec('SET ROLE dtph_runtime');
  assert.equal((await db.query('SELECT value FROM management_contacts_config')).rows[0].value,'[]');
  await assert.rejects(db.query("SELECT value FROM app_meta WHERE key='private_config_test'"),error=>error.code==='42501');
  await db.exec('RESET ROLE');
 }finally{await db.exec('RESET ROLE');await db.close();}
});
