import {validateAiChat} from './ai-chat.mjs';
import {createAiSettings} from './ai-settings.mjs';
import {analyzeWithProvider,analyzeWithFallback} from './analysis.mjs';
import {analysisEvidence,analysisFocus,validateAnalysisFilters} from '../src/lib/analysis.ts';
import express from 'express';
import {findRegistrationMatches} from '../src/lib/registration-matches.ts';
import {recognitionTags,selectedRecognitionTags} from '../src/lib/recognition-tags.ts';
import {DEV_ACCOUNT} from './dev-account.mjs';
import {defaultSchemas,isProfileFieldAvailable,normalizeRegistrationSchema} from '../src/lib/registration.ts';
import {currentWard,getTeam,teamsForGroup,groupForTeam} from '../src/lib/areas.ts';
import {registrationGroup} from '../src/lib/registration-flow.ts';
import {legacyProvinces} from '../src/lib/provinces.ts';
import {randomBytes,randomUUID,createHash,createHmac,scrypt as scryptCallback,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
const scrypt=promisify(scryptCallback),hash=value=>createHash('sha256').update(value).digest('hex'),token=()=>randomBytes(32).toString('hex');
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
export async function passwordHash(password){const salt=token();return `${salt}:${(await scrypt(password,salt,64)).toString('hex')}`;}
async function passwordMatches(password,encoded){const [salt,key]=encoded.split(':');const value=await scrypt(password,salt,64);return value.length===Buffer.from(key,'hex').length&&timingSafeEqual(value,Buffer.from(key,'hex'));}
const fields=['name','birthday','phone','email','address','area','group','referrer','joined','avatar'];
const configurable=['name','birthday','phone','email','address','group','joined','avatar'];
function profile(row){return {references:{},...Object.fromEntries(['id',...fields].map(k=>[k,row[k] instanceof Date?row[k].toISOString().slice(0,10):row[k]??''])),registrationStatus:row.registration_status??'approved',submittedAt:row.submitted_at instanceof Date?row.submitted_at.toISOString():row.submitted_at,profileData:{...Object.fromEntries(Object.entries(row.profile_data??{}).filter(([key])=>isProfileFieldAvailable(key,row.group))),addressNew:currentWard(row.profile_data?.address??row.address)},profileVersion:row.profile_version??1,team:row.profile_data&&Object.hasOwn(row.profile_data,'team')?(row.profile_data.team?Number(row.profile_data.team):null):getTeam(row.area??'',row.group)};}
export async function createBackend({dataDir='./.local/postgres',uploadDir='./.local/avatars',seedData=false,now=()=>Date.now(),rateLimits=true,database,production=false,initialize=true,secret:configuredSecret,origin,storage}={}){
 if(process.env.NODE_ENV==='production'&&!production)throw new Error('Use createProductionBackend for production.');
 if(production&&(!database||initialize||seedData||!configuredSecret||!origin||!storage))throw new Error('Production requires external database/storage, stable secret, no local seeding.');
 let db=database;
 if(!db){const {PGlite}=await import('@electric-sql/pglite');if(dataDir!=='memory://')await mkdir(path.dirname(path.resolve(/* turbopackIgnore: true */ dataDir)),{recursive:true});db=new PGlite(dataDir);await db.waitReady;}
 if(initialize){
  // Explicit static paths prevent Turbopack folding every dynamic URL to the first file.
  await db.exec(await readFile(new URL('./migrations/001_initial.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('./migrations/002_member_email.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('./migrations/004_staff_portal.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('./migrations/005_staff_roles.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('./migrations/006_group_profiles.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('./migrations/007_registration_approval.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('./migrations/008_registration_rejection.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('./migrations/009_adult_registration_fields.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('./migrations/010_workbook_profiles.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('./migrations/011_intake_nickname.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('./migrations/012_activity_status.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('./migrations/013_profile_fields.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('./migrations/014_recognition_tags.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('./migrations/015_optional_import_dates.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('./migrations/016_referrer_text.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('./migrations/018_caregiver_text.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('./migrations/019_team_group.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('./migrations/020_management_directory.sql',import.meta.url),'utf8'));
 }
 let secret=configuredSecret;
 if(!secret){const existing=await db.query("SELECT value FROM app_meta WHERE key='staff_session_secret'");secret=existing.rows[0]?.value??token();if(!existing.rows.length)await db.query("INSERT INTO app_meta VALUES ('staff_session_secret',$1)",[secret]);}
 const aiSettings=createAiSettings({secret,file:!production&&dataDir!=='memory://'?path.join(path.dirname(path.resolve(dataDir)),'ai-settings.json'):undefined});
 const seed=seedData;
 if(seedData&&!Array.isArray(seedData.members))throw new Error('Demo data must be supplied explicitly by tests.');
 if(seedData&&!(await db.query('SELECT id FROM members LIMIT 1')).rows.length){
  await db.transaction(async tx=>{
   for(const m of seed.members)await tx.query('INSERT INTO members (id,name,birthday,phone,address,area,"group",referrer,joined,avatar) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[m.id,m.name,m.birthday,m.phone,m.address,m.area,m.group,m.referrer||null,m.joined,m.avatar]);
   await tx.query("INSERT INTO classes VALUES ('tldd-01','Tâm Lý Đạo Đức','children')");
   for(const e of seed.enrollments)await tx.query('INSERT INTO enrollments VALUES ($1,$2,$3)',[e.memberId,e.classId,e.date]);
   await tx.query("UPDATE members SET profile_data=jsonb_strip_nulls(jsonb_build_object('name',name,'avatar',avatar,'birthYear',EXTRACT(YEAR FROM birthday)::integer,'address',address)) || CASE WHEN \"group\"='children' THEN jsonb_build_object('studentCode',id,'studentPhone',phone) ELSE jsonb_build_object('phone',phone) END");
   for(const [field,required]of Object.entries(seed.requirements))if(configurable.includes(field))await tx.query('INSERT INTO registration_fields VALUES ($1,$2) ON CONFLICT DO NOTHING',[field,required]);
  });
 }
 // The source-defined bootstrap is local only; never create production credentials from source.
 if(!production&&!(await db.query('SELECT id FROM staff_accounts WHERE id=$1',[DEV_ACCOUNT.id])).rows.length)await db.query("INSERT INTO staff_accounts(id,username,display_name,password_hash,role) VALUES ($1,$2,'Nhà phát triển',$3,'dev') ON CONFLICT DO NOTHING",[DEV_ACCOUNT.id,DEV_ACCOUNT.username,await passwordHash(DEV_ACCOUNT.password)]);
 const app=express();app.disable('x-powered-by');app.use(express.json({limit:'2mb'}));
 async function limit(scope,maximum,windowMs){const key=createHmac('sha256',secret).update(scope).digest('hex'),window=Math.floor(now()/windowMs);const result=await db.query('INSERT INTO rate_limits (scope_key,window_id,hits) VALUES ($1,$2,1) ON CONFLICT (scope_key) DO UPDATE SET hits=CASE WHEN rate_limits.window_id=EXCLUDED.window_id THEN rate_limits.hits+1 ELSE 1 END,window_id=EXCLUDED.window_id RETURNING hits',[key,window]);if(result.rows[0].hits>maximum)fail(429,'Quá nhiều yêu cầu. Vui lòng thử lại sau.');}
 app.use('/api',async(req,res,next)=>{try{
  res.set('Cache-Control','no-store');res.set('X-Content-Type-Options','nosniff');
  if(!['GET','HEAD'].includes(req.method)&&(!req.headers.origin||!(production?req.headers.origin===origin:/^http:\/\/(127\.0\.0\.1|localhost):(5173|4173|3001)$/.test(req.headers.origin))))fail(403,'Nguồn yêu cầu không hợp lệ.');
  if(rateLimits&&/^\/admin\/login\/?$/i.test(req.path))await limit('staff-login-ip:'+req.ip,20,60000);
  next();
 }catch(e){next(e);}});
 const route=(method,url,fn)=>app[method](url,async(req,res,next)=>{try{await fn(req,res);}catch(e){next(e);}});
 async function session(req,required=true,executor=db){const raw=(req.headers.cookie??'').split(';').map(x=>x.trim()).find(x=>x.startsWith('ph_staff_session='))?.slice(17);if(!raw){if(required)fail(401,'Vui lòng đăng nhập quản trị.');return null;}
  const row=(await executor.query('SELECT a.id,a.username,a.display_name AS "displayName",a.role,s.token_hash FROM staff_sessions s JOIN staff_accounts a ON a.id=s.staff_id WHERE s.token_hash=$1 AND s.expires_at>$2 AND a.active=true',[hash(raw),now()])).rows[0];if(!row&&required)fail(401,'Phiên quản trị đã hết hạn.');return row??null;
 }
 async function issueSession(tx,id){const raw=token();await tx.query('INSERT INTO staff_sessions VALUES ($1,$2,$3)',[hash(raw),id,now()+8*3600000]);return raw;}
 const requireDev=s=>{if(s.role!=='dev')fail(403,'Chỉ Dev có quyền thực hiện.');};
 const requireAdmin=s=>{if(!['admin','dev'].includes(s.role))fail(403,'Chỉ quản lý tổng có quyền thực hiện.');};
 async function managed(s,classId,executor=db){return ['admin','dev'].includes(s.role)||(await executor.query('SELECT 1 FROM staff_class_managers WHERE staff_id=$1 AND class_id=$2',[s.id,classId])).rows.length>0;}
 function checkPassword(value){if(typeof value!=='string'||value.length<8||value.length>128)fail(400,'Mật khẩu quản trị cần từ 8 đến 128 ký tự.');if(production&&value===DEV_ACCOUNT.password)fail(400,'Vui lòng sử dụng mật khẩu riêng, không dùng mật khẩu khởi tạo.');}
 async function aiDeveloper(req){const actor=await session(req);requireDev(actor);if(production)fail(404,'Cài đặt AI đang thử nghiệm trên local.');return actor;}
 route('get','/api/admin/ai',async(req,res)=>{await aiDeveloper(req);res.json(await aiSettings.status());});
 route('put','/api/admin/ai',async(req,res)=>{const actor=await aiDeveloper(req);if(Number((await db.query('SELECT expires_at FROM staff_sessions WHERE token_hash=$1',[actor.token_hash])).rows[0]?.expires_at)-now()<8*3600000-600000)fail(403,'Vui lòng đăng nhập lại để lưu cài đặt AI.');if(rateLimits)await limit('ai-settings:'+actor.id,10,60000);res.json(await aiSettings.save(req.body));});
 route('post','/api/admin/ai/test',async(req,res)=>{
  const actor=await aiDeveloper(req);if(rateLimits)await limit('ai-test:'+actor.id,3,60000);
  const provider=req.body?.provider??'google';if(!['google','openrouter'].includes(provider))fail(400,'Dịch vụ AI không hợp lệ.');
  const saved=await aiSettings.read(),config={provider,model:provider==='google'?saved.model:saved.openrouterModel,apiKey:provider==='google'?saved.apiKey:saved.openrouterApiKey};
  await analyzeWithProvider({facts:[{id:'all',label:'Dữ liệu kiểm tra kết nối, không phải hồ sơ thật',count:0}]},'Chỉ kiểm tra kết nối, trả summary ngắn và findings rỗng.',config);
  res.json({ok:true,model:config.model,provider});
 });
 route('post','/api/analysis',async(req,res)=>{
  const actor=await session(req);
  if(production)fail(404,'Tính năng đang thử nghiệm trên local.');
  let filters;try{filters=validateAnalysisFilters(req.body?.filters);}catch{fail(400,'Bộ lọc không hợp lệ.');}
  const focus=req.body?.focus;
  if(!Object.hasOwn(analysisFocus,focus))fail(400,'Nội dung phân tích không hợp lệ.');
  const chat=validateAiChat(req.body?.chat);
  if(rateLimits)await limit('analysis:'+actor.id,5,60000);
  const rows=(await db.query("SELECT * FROM members WHERE registration_status IN ('approved','pending')")).rows.map(profile);
  const evidence=analysisEvidence(rows,filters);
  if(!evidence.facts.some(f=>f.count))return res.json({model:'',summary:'Chưa có hồ sơ trong phạm vi đang chọn.',findings:[],evidence,generatedAt:new Date(now()).toISOString()});
  const result=await analyzeWithFallback(evidence,focus,await aiSettings.read(),{chat});
  res.json({...result,evidence,generatedAt:new Date(now()).toISOString()});
 });
 route('get','/api/health',async(_,res)=>{await db.query('SELECT id FROM staff_accounts LIMIT 1');res.json({ok:true,database:production?'Supabase PostgreSQL':'PostgreSQL / PGlite',mode:'staff-portal'});});
 route('get','/api/bootstrap',async(req,res)=>res.json(await db.transaction(async tx=>{
  const s=await session(req,false,tx);if(!s)return {session:null,managedClassIds:[],classes:[],store:{members:[],enrollments:[],requirements:{}}};
  const schemas=Object.fromEntries((await tx.query('SELECT * FROM registration_schemas')).rows.map(r=>[r.group_id,normalizeRegistrationSchema({group:r.group_id,version:r.version,fields:r.fields})]));
  const requirements=Object.fromEntries((await tx.query('SELECT * FROM registration_fields')).rows.filter(r=>configurable.includes(r.field)).map(r=>[r.field,r.required]));
  const classes=(await tx.query('SELECT * FROM classes')).rows;
  const records=(await tx.query('SELECT * FROM members ORDER BY submitted_at DESC,id')).rows;const members=records.filter(m=>m.registration_status==='approved').map(m=>profile(m));const pendingRegistrations=records.filter(m=>m.registration_status==='pending').map(m=>profile(m));
  const enrollments=(await tx.query('SELECT e.member_id AS "memberId",e.class_id AS "classId",e.date FROM enrollments e JOIN members m ON m.id=e.member_id WHERE m.registration_status=\'approved\'')).rows.map(e=>({...e,date:e.date instanceof Date?e.date.toISOString().slice(0,10):e.date}));
  const demoData=!production&&(await tx.query("SELECT 1 FROM app_meta WHERE key='local_dashboard_demo_v1'")).rows.length>0;
  let managementContacts=[];
  try{const value=JSON.parse((await tx.query("SELECT value FROM management_contacts_config")).rows[0]?.value??'[]');if(Array.isArray(value))managementContacts=value.filter(contact=>['name','dharmaName','role','phone'].every(key=>typeof contact?.[key]==='string')&&/^0[35789]\d{8}$/.test(contact.phone)).map(({name,dharmaName,role,phone})=>({name,dharmaName,role,phone}));}catch{}
  return {demoData,schemas,pendingRegistrations,managementContacts,session:{id:s.id,username:s.username,displayName:s.displayName,role:s.role},managedClassIds:classes.map(c=>c.id),classes,store:{members,enrollments,requirements}};
 })));
 const dummyHash=await passwordHash(token());
 route('post','/api/admin/login',async(req,res)=>{const {username,password}=req.body;checkPassword(password);if(typeof username!=='string'||!/^[a-z0-9][a-z0-9._-]{0,39}$/i.test(username.trim()))fail(401,'Tên đăng nhập hoặc mật khẩu không đúng.');const identity=username.trim().toLowerCase();if(rateLimits)await limit('staff-login-name:'+identity,10,900000);
  const raw=await db.transaction(async tx=>{
   // Share the account lock with resets so an old credential cannot mint a later session.
   const a=(await tx.query('SELECT * FROM staff_accounts WHERE username=$1 AND active=true FOR UPDATE',[identity])).rows[0];const matches=await passwordMatches(password,a?.password_hash??dummyHash);if(!a||!matches)fail(401,'Tên đăng nhập hoặc mật khẩu không đúng.');return issueSession(tx,a.id);
  });res.cookie('ph_staff_session',raw,{httpOnly:true,secure:production,sameSite:'strict',maxAge:8*3600000,path:'/api'});res.json({ok:true});
 });
 route('post','/api/admin/logout',async(req,res)=>{const s=await session(req,false);if(s)await db.query('DELETE FROM staff_sessions WHERE token_hash=$1',[s.token_hash]);res.clearCookie('ph_staff_session',{path:'/api'});res.json({ok:true});});
 route('get','/api/admin/accounts',async(req,res)=>{requireDev(await session(req));res.json({accounts:(await db.query("SELECT id,username,role FROM staff_accounts WHERE role<>'dev' ORDER BY created_at,id")).rows});});
 route('post','/api/admin/accounts',async(req,res)=>{const actor=await session(req);requireDev(actor);const {username,password,role}=req.body;checkPassword(password);if(typeof username!=='string'||!/^[a-z0-9]{1,40}$/i.test(username)||!['admin','manager'].includes(role))fail(400,'ID chỉ gồm chữ cái và chữ số, tối đa 40 ký tự.');
  const id=randomUUID(),encoded=await passwordHash(password);await db.transaction(async tx=>{await tx.query('INSERT INTO staff_accounts(id,username,display_name,password_hash,role) VALUES ($1,$2,$2,$3,$4)',[id,username.toLowerCase(),encoded,role]);await tx.query("INSERT INTO audit_log(actor,action,target) VALUES ($1,'staff_create',$2)",[actor.id,id]);});res.status(201).json({ok:true});});
 route('patch','/api/admin/accounts/:id/password',async(req,res)=>{const actor=await session(req);requireDev(actor);checkPassword(req.body.password);await db.transaction(async tx=>{const result=await tx.query("UPDATE staff_accounts SET password_hash=$2 WHERE id=$1 AND role IN ('admin','manager') RETURNING id",[req.params.id,await passwordHash(req.body.password)]);if(!result.rows.length)fail(404,'Không tìm thấy tài khoản.');await tx.query('DELETE FROM staff_sessions WHERE staff_id=$1',[req.params.id]);await tx.query("INSERT INTO audit_log(actor,action,target) VALUES ($1,'staff_password_reset',$2)",[actor.id,req.params.id]);});res.json({ok:true});});
 route('delete','/api/admin/accounts/:id',async(req,res)=>{const actor=await session(req);requireDev(actor);await db.transaction(async tx=>{const account=(await tx.query("SELECT id FROM staff_accounts WHERE id=$1 AND role IN ('admin','manager') FOR UPDATE",[req.params.id])).rows[0];if(!account)fail(404,'Không tìm thấy tài khoản.');await tx.query('DELETE FROM staff_sessions WHERE staff_id=$1',[account.id]);await tx.query('DELETE FROM staff_class_managers WHERE staff_id=$1',[account.id]);await tx.query('DELETE FROM staff_accounts WHERE id=$1',[account.id]);await tx.query("INSERT INTO audit_log(actor,action,target) VALUES ($1,'staff_delete',$2)",[actor.id,account.id]);});res.json({ok:true});});
 route('patch','/api/admin/password',async(req,res)=>{const actor=await session(req);checkPassword(req.body.password);if(typeof req.body.currentPassword!=='string'||req.body.currentPassword.length>128)fail(400,'Vui lòng nhập mật khẩu hiện tại hợp lệ.');const encoded=await passwordHash(req.body.password);await db.transaction(async tx=>{const account=(await tx.query('SELECT password_hash FROM staff_accounts WHERE id=$1 FOR UPDATE',[actor.id])).rows[0];if(!await passwordMatches(req.body.currentPassword,account.password_hash))fail(403,'Mật khẩu hiện tại không đúng.');await tx.query('UPDATE staff_accounts SET password_hash=$2 WHERE id=$1',[actor.id,encoded]);await tx.query('DELETE FROM staff_sessions WHERE staff_id=$1',[actor.id]);await tx.query("INSERT INTO audit_log(actor,action,target) VALUES ($1,'staff_password_change',$1)",[actor.id]);});res.clearCookie('ph_staff_session',{path:'/api'});res.json({ok:true});});
 route('get','/api/search',async(req,res)=>{const staff=await session(req);const q=typeof req.query.q==='string'?req.query.q.trim():'';if(q.length<2||q.length>100)return res.json({results:[]});if(rateLimits)await limit('staff-search:'+staff.id,30,60000);const pattern='%'+q.replace(/[\\%_]/g,'\\$&')+'%';const results=(await db.query(`SELECT name,"group" FROM members WHERE registration_status='approved' AND name ILIKE $1 ORDER BY name LIMIT 20`,[pattern])).rows;res.json({results});});
 route('get','/api/member-options',async(req,res)=>{const staff=await session(req);if(rateLimits)await limit('member-options:'+staff.id,90,60000);const q=typeof req.query.q==='string'?req.query.q.trim():'';const id=typeof req.query.id==='string'?req.query.id:'';if(!id&&(q.length<2||q.length>100))return res.json({results:[]});if(id.length>100)fail(400,'ID không hợp lệ.');const rows=(await db.query("SELECT id,name,\"group\",avatar,profile_data->>'dharmaName' AS dharma_name FROM members WHERE registration_status='approved' AND "+(id?'id=$1':"name ILIKE $1")+" ORDER BY name,id LIMIT 12",[id||'%'+q.replace(/[\\%_]/g,'\\$&')+'%'])).rows;res.json({results:rows.map(r=>({id:r.id,name:r.name,group:r.group,dharmaName:r.dharma_name??'',avatar:r.avatar?'/api/member-portraits/'+r.id:''}))});});
 route('get','/api/member-portraits/:id',async(req,res)=>{const staff=await session(req);if(rateLimits)await limit('member-portraits:'+staff.id,180,60000);const row=(await db.query("SELECT avatar FROM members WHERE id=$1 AND registration_status='approved'",[req.params.id])).rows[0];const key=row?.avatar?.split('/').at(-1);if(!key||!/^[a-f0-9-]{36}\.webp$/.test(key))fail(404,'Không tìm thấy ảnh.');res.type('webp').send(storage?await storage.get(key):await readFile(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ uploadDir,key)));});
 async function serialize(row){return profile(row);}
 async function schemaFor(group,executor=db){if(!Object.hasOwn(defaultSchemas,group))fail(400,'Nhóm sinh hoạt không hợp lệ.');const row=(await executor.query('SELECT * FROM registration_schemas WHERE group_id=$1',[group])).rows[0];if(!row)fail(503,'Biểu mẫu chưa sẵn sàng.');return normalizeRegistrationSchema({group,version:row.version,fields:row.fields});}
 function validateValues(input,schema,staff=false,old={}){
  if(!input||typeof input!=='object'||Array.isArray(input))fail(400,'Thông tin biểu mẫu không hợp lệ.');
  const allowed=schema.fields.filter(f=>staff||!f.staffOnly);const keys=new Set(allowed.filter(f=>!f.readOnly).map(f=>f.key));
  if(Object.keys(input).some(key=>!keys.has(key)))fail(400,'Biểu mẫu có trường không hợp lệ hoặc không được phép cập nhật.');
  const values=Object.fromEntries(Object.entries(old).filter(([key])=>!['job','hometown'].includes(key)));const currentYear=new Date(now()).getUTCFullYear();
  for(const f of allowed.filter(f=>!f.readOnly)){
   if(f.type==='tags'){
    if(old[f.key]&&!Array.isArray(old[f.key]))values.legacyActivityStatus=old[f.key];
    const raw=Object.hasOwn(input,f.key)?input[f.key]:(old[f.key]??[]);
    // Retain the previous activity classification separately, never infer a merit tag.
    if(!Array.isArray(raw)&&input[f.key]===undefined){if(raw)values.legacyActivityStatus=raw;values[f.key]=[];continue;}
    const permittedTags = new Set([...recognitionTags,...selectedRecognitionTags(old[f.key])].map(tag => tag.id));
    if(!Array.isArray(raw)||raw.length>permittedTags.size||raw.some(id=>typeof id!=='string'||!permittedTags.has(id)))fail(400,'Vui lòng chọn thẻ tình trạng trong danh sách.');
    values[f.key]=selectedRecognitionTags(raw).map(t=>t.id);continue;
   }
   let value=input[f.key]??old[f.key]??'';if(!['string','number'].includes(typeof value))fail(400,f.label+' không hợp lệ.');value=typeof value==='string'?value.trim():value;
   if(value===''){if(f.required)fail(400,'Vui lòng cung cấp '+f.label+'.');values[f.key]='';continue;}
   if(['year','number','team'].includes(f.type)){if(!/^\d+$/.test(String(value)))fail(400,f.label+' phải là số nguyên.');value=Number(value);if(!Number.isSafeInteger(value)||value<0||value>100000)fail(400,f.label+' không hợp lệ.');if(f.type==='year'&&(value<1900||value>currentYear))fail(400,f.label+' phải từ 1900 đến '+currentYear+'.');if(f.type==='team'&&!teamsForGroup(schema.group).includes(value))fail(400,'Vui lòng chọn tổ phù hợp với chúng.');}
   else{value=String(value);if(value.length>(f.type==='image'?1500000:f.type==='textarea'?5000:200))fail(400,f.label+' vượt độ dài cho phép.');if(f.type==='select'&&!f.options?.includes(value)&&!(['status','position'].includes(f.key)&&staff&&value===old[f.key])&&!(f.allowOther&&value.startsWith('Khác: ')&&value.slice(6).trim()))fail(400,f.label+' không hợp lệ.');if(f.type==='ward'&&!getTeam(value,schema.group)&&!(staff&&value===old[f.key]))fail(400,'Vui lòng chọn phường trong danh sách.');if(f.type==='province'&&!legacyProvinces.includes(value))fail(400,'Vui lòng chọn tỉnh/thành theo địa chỉ cũ.');if(f.type==='phone'&&!/^0[35789]\d{8}$/.test(value))fail(400,f.label+' cần 10 chữ số.');if(f.type==='date'&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))fail(400,'Ngày học không hợp lệ.');}
   if(f.key==='birthday'&&String(value)>new Date(now()).toISOString().slice(0,10))fail(400,'Ngày sinh không thể ở tương lai.');
   values[f.key]=value;
  }
  return values;
 }
 route('get','/api/registration-schemas/:group',async(req,res)=>{const s=await session(req,false);const schema=await schemaFor(req.params.group);res.json({schema:{...schema,fields:s&&['admin','dev'].includes(s.role)?schema.fields:schema.fields.filter(f=>!f.staffOnly)}});});
 route('post','/api/registrations/:group',async(req,res)=>{
  if(rateLimits)await limit('registration:'+req.ip,5,60000);
  const {values,requestId,website}=req.body??{};if(website||typeof requestId!=='string'||!/^[a-f0-9-]{36}$/.test(requestId))fail(400,'Yêu cầu đăng ký không hợp lệ.');
  const actor=await session(req,false);const status=actor?'approved':'pending';
  const requestedGroup=req.params.group==='auto'?registrationGroup(String(values?.birthday??''),new Date(now()).toLocaleDateString('en-CA',{timeZone:'Asia/Ho_Chi_Minh'}),values?.address,values?.team):Object.hasOwn(defaultSchemas,req.params.group)?groupForTeam(req.params.group,values?.address,values?.team):req.params.group;if(!requestedGroup)fail(400,'Vui lòng nhập ngày sinh hợp lệ để xác định nhóm sinh hoạt.');const schema=await schemaFor(requestedGroup),data=validateValues(values,schema);const fingerprint=hash(JSON.stringify({group:schema.group,values:data}));
  const existing=(await db.query('SELECT r.fingerprint,m.registration_status FROM registration_submissions r JOIN members m ON m.id=r.member_id WHERE r.request_id=$1',[requestId])).rows[0];if(existing){if(existing.fingerprint!==fingerprint)fail(409,'Yêu cầu đăng ký đã được sử dụng.');return res.json({ok:true,status:existing.registration_status});}
  data.avatar=await avatar(data.avatar??'','');
  await db.transaction(async tx=>{const inserted=(await tx.query(`INSERT INTO members(name,phone,address,\"group\",avatar,profile_data,profile_version,registration_status,submitted_by,approved_by,approved_at,birthday,area,joined) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,CASE WHEN $8='approved' THEN now() ELSE NULL END,$11,$3,$12) RETURNING id`,[data.name??'',data.phone??'',data.address??'',schema.group,data.avatar,JSON.stringify(data),schema.version,status,actor?.id??null,actor?.id??null,data.birthday||null,new Date(now()).toLocaleDateString('en-CA',{timeZone:'Asia/Ho_Chi_Minh'})])).rows[0];await tx.query('INSERT INTO registration_submissions VALUES ($1,$2,$3)',[requestId,fingerprint,inserted.id]);await tx.query("INSERT INTO audit_log(actor,action,target) VALUES ($1,$2,$3)",[actor?.id??null,status==='pending'?'registration_pending':'staff_registration',inserted.id]);});res.status(201).json({ok:true,status});
 });
 route('post','/api/registrations/:id/resolve-duplicate',async(req,res)=>{
  const actor=await session(req);requireAdmin(actor);
  const {candidateId,discard}=req.body??{};
  if(typeof candidateId!=='string'||candidateId.length>100||candidateId===req.params.id||!['candidate','pending'].includes(discard))fail(400,'Lựa chọn đối chiếu không hợp lệ.');
  const discardedId=await db.transaction(async tx=>{
   const rows=(await tx.query('SELECT * FROM members WHERE id=$1 OR id=$2 ORDER BY id FOR UPDATE',[req.params.id,candidateId])).rows;
   const current=rows.find(m=>m.id===req.params.id),candidate=rows.find(m=>m.id===candidateId);
   if(!current||!candidate)fail(404,'Không tìm thấy hồ sơ đối chiếu.');
   if(current.registration_status!=='pending'||!['pending','approved'].includes(candidate.registration_status))fail(409,'Hồ sơ đã được xử lý. Vui lòng tải lại danh sách.');
   if(!findRegistrationMatches([profile(current)],[profile(candidate)]).get(current.id)?.length)fail(409,'Hai hồ sơ không còn khớp thông tin để xử lý trùng.');
   const removed=discard==='pending'?current:candidate;
   await tx.query("UPDATE members SET registration_status='rejected' WHERE id=$1",[removed.id]);
   await tx.query("INSERT INTO audit_log(actor,action,target) VALUES ($1,'registration_duplicate_discard',$2)",[actor.id,removed.id]);
   return removed.id;
  });
  res.json({ok:true,discardedId});
 });
 route('post','/api/registrations/:id/approve',async(req,res)=>{const actor=await session(req);requireAdmin(actor);const row=await db.transaction(async tx=>{const old=(await tx.query('SELECT * FROM members WHERE id=$1 FOR UPDATE',[req.params.id])).rows[0];if(!old)fail(404,'Không tìm thấy hồ sơ đăng ký.');if(old.registration_status==='approved')return old;if(old.registration_status!=='pending')fail(409,'Hồ sơ đã được từ chối.');const approved=(await tx.query("UPDATE members SET registration_status='approved',approved_at=now(),approved_by=$2 WHERE id=$1 RETURNING *",[old.id,actor.id])).rows[0];await tx.query("INSERT INTO audit_log(actor,action,target) VALUES ($1,'registration_approve',$2)",[actor.id,old.id]);return approved;});res.json({ok:true,member:await serialize(row)});});
 route('post','/api/registrations/:id/reject',async(req,res)=>{const actor=await session(req);requireAdmin(actor);const row=await db.transaction(async tx=>{const old=(await tx.query('SELECT * FROM members WHERE id=$1 FOR UPDATE',[req.params.id])).rows[0];if(!old)fail(404,'Không tìm thấy hồ sơ đăng ký.');if(old.registration_status==='rejected')return old;if(old.registration_status!=='pending')fail(409,'Hồ sơ đã được duyệt.');const rejected=(await tx.query("UPDATE members SET registration_status='rejected' WHERE id=$1 RETURNING *",[old.id])).rows[0];await tx.query("INSERT INTO audit_log(actor,action,target) VALUES ($1,'registration_reject',$2)",[actor.id,old.id]);return rejected;});res.json({ok:true,member:await serialize(row)});});
 async function updateGroupProfile(req,res,old){const previous={address:old.address,...old.profile_data};
  const group=groupForTeam(old.group,req.body.profileData.address??previous.address,req.body.profileData.team??previous.team);
  const schema=await schemaFor(group),data=validateValues(req.body.profileData,schema,true,previous);data.avatar=await avatar(data.avatar??'',old.avatar);const actor=await session(req);const row=await db.transaction(async tx=>{const result=(await tx.query('UPDATE members SET name=$2,phone=$3,address=$4,avatar=$5,profile_data=$6::jsonb,profile_version=$7,birthday=$8,area=$4 WHERE id=$1 RETURNING *',[old.id,data.name??old.name,data.phone??'',data.address??old.address,data.avatar,JSON.stringify(data),schema.version,data.birthday||null])).rows[0];await tx.query("INSERT INTO audit_log(actor,action,target) VALUES ($1,'profile_update',$2)",[actor.id,old.id]);return result;});res.json({ok:true,member:await serialize(row)});}
 async function avatar(value,old){if(!value||value===old)return value;if(!/^data:image\/(webp|png|jpeg);base64,/.test(value))fail(400,'Ảnh đại diện không hợp lệ.');let buffer;try{buffer=await sharp(Buffer.from(value.split(',')[1],'base64'),{limitInputPixels:20000000}).rotate().resize(360,480,{fit:'cover',position:'centre'}).webp({quality:80}).toBuffer();}catch{fail(400,'Không đọc được ảnh đại diện.');}const key=randomUUID()+'.webp';if(storage)await storage.put(key,buffer);else{await mkdir(uploadDir,{recursive:true});await writeFile(path.join(uploadDir,key),buffer);}return '/api/avatars/'+key;}
 async function updateMember(req,res,classId=null){const s=await session(req);requireAdmin(s);if(classId){if(!await managed(s,classId))fail(403,'Không có quyền quản lý lớp này.');if(!(await db.query('SELECT 1 FROM enrollments WHERE class_id=$1 AND member_id=$2',[classId,req.params.id])).rows.length)fail(404,'Học viên không thuộc lớp này.');}else requireAdmin(s);const old=(await db.query('SELECT * FROM members WHERE id=$1',[req.params.id])).rows[0];if(!old)fail(404,'Không tìm thấy hồ sơ.');if(req.body?.profileData)return updateGroupProfile(req,res,old);fail(400,'Vui lòng cập nhật theo biểu mẫu hồ sơ hiện tại.');}
 route('delete','/api/members/:id',async(req,res)=>{
  const actor=await session(req);requireAdmin(actor);
  await db.transaction(async tx=>{
   const member=(await tx.query('SELECT id,registration_status FROM members WHERE id=$1 FOR UPDATE',[req.params.id])).rows[0];
   if(!member)fail(404,'Không tìm thấy hồ sơ.');
   if(member.registration_status==='rejected')return;
   await tx.query("UPDATE members SET registration_status='rejected' WHERE id=$1",[member.id]);
   await tx.query("INSERT INTO audit_log(actor,action,target) VALUES ($1,'member_delete',$2)",[actor.id,member.id]);
  });
  res.json({ok:true,id:req.params.id});
 });
 route('patch','/api/members/:id',async(req,res)=>updateMember(req,res));
 route('patch','/api/classes/:classId/members/:id',async(req,res)=>updateMember(req,res,req.params.classId));
 route('put','/api/enrollments/:classId/:memberId',async(req,res)=>{const enrollment=await db.transaction(async tx=>{const s=await session(req,true,tx);requireAdmin(s);if(!await managed(s,req.params.classId,tx))fail(403,'Không có quyền quản lý lớp này.');if(!(await tx.query("SELECT 1 FROM members WHERE id=$1 AND registration_status='approved'",[req.params.memberId])).rows.length)fail(400,'Hồ sơ cần được duyệt trước khi tham gia lớp.');return (await tx.query('INSERT INTO enrollments(member_id,class_id) VALUES ($1,$2) ON CONFLICT(member_id,class_id) DO UPDATE SET date=enrollments.date RETURNING member_id AS "memberId",class_id AS "classId",date',[req.params.memberId,req.params.classId])).rows[0];});res.json({ok:true,enrollment:{...enrollment,date:enrollment.date instanceof Date?enrollment.date.toISOString().slice(0,10):enrollment.date}});});
 route('delete','/api/enrollments/:classId/:memberId',async(req,res)=>{const s=await session(req);requireAdmin(s);if(!await managed(s,req.params.classId))fail(403,'Không có quyền quản lý lớp này.');await db.query('DELETE FROM enrollments WHERE class_id=$1 AND member_id=$2',[req.params.classId,req.params.memberId]);res.json({ok:true});});
 route('get','/api/avatars/:key',async(req,res)=>{const s=await session(req);if(!/^[a-f0-9-]{36}\.webp$/.test(req.params.key))fail(404,'Không tìm thấy ảnh.');const known=(await db.query('SELECT 1 FROM members WHERE avatar=$1',['/api/avatars/'+req.params.key])).rows.length;if(!known)fail(404,'Không tìm thấy ảnh.');res.type('webp').send(storage?await storage.get(req.params.key):await readFile(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ uploadDir,req.params.key)));});
 app.use((err,req,res,next)=>{if(res.headersSent)return next(err);if(err.code==='23505'){err.status=409;err.message=err.constraint==='staff_accounts_username_key'?'Tên đăng nhập quản trị đã được sử dụng.':'Thông tin trùng với dữ liệu hiện có.';}const status=err.status??(['23503','22008'].includes(err.code)?400:500);if(status===500)console.error('API request failed:',err.code??'internal');res.status(status).json({error:status===500?'Không thể xử lý yêu cầu. Vui lòng thử lại.':err.message});});
 return {app,db};
}
