import {createCipheriv,createDecipheriv,hkdfSync,randomBytes} from 'node:crypto';
import {readFile,mkdir,writeFile,rename,unlink} from 'node:fs/promises';
import path from 'node:path';
export const DEFAULT_AI_MODEL='gemini-3.5-flash-lite';
const invalid=message=>Object.assign(new Error(message),{status:400});
export function createAiSettings({secret,file,database,env=process.env}){
 const key=Buffer.from(hkdfSync('sha256',secret,'dtph-google-ai-v1','settings',32));
 let memory=null,queue=Promise.resolve();
 function seal(value){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);return Buffer.concat([iv,cipher.update(value,'utf8'),cipher.final(),cipher.getAuthTag()]).toString('base64url');}
 function open(value){const bytes=Buffer.from(value,'base64url');if(bytes.length<29)throw new Error('Invalid AI settings');const cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));cipher.setAuthTag(bytes.subarray(-16));return Buffer.concat([cipher.update(bytes.subarray(12,-16)),cipher.final()]).toString('utf8');}
 async function read(executor=database){
  let stored=executor?(await executor.query('SELECT value FROM ai_settings WHERE id=1')).rows[0]?.value:memory;
  if(file){try{stored=JSON.parse(await readFile(/* turbopackIgnore: true */ file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw new Error('Không thể đọc cấu hình AI local.');}}
  return {model:stored?.model||env.GEMINI_MODEL||DEFAULT_AI_MODEL,apiKey:stored?.encryptedKey?open(stored.encryptedKey):env.GEMINI_API_KEY||'',primary:stored?.primary||'google',openrouterModel:stored?.openrouterModel||env.OPENROUTER_MODEL||'google/gemini-2.5-flash-lite',openrouterApiKey:stored?.encryptedRouterKey?open(stored.encryptedRouterKey):env.OPENROUTER_API_KEY||''};
 }
 async function status(){const config=await read();return {model:config.model,configured:Boolean(config.apiKey),primary:config.primary,openrouterModel:config.openrouterModel,openrouterConfigured:Boolean(config.openrouterApiKey)};}
 async function persist(input,executor){
   if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['model','apiKey','primary','openrouterModel','openrouterApiKey'].includes(k)))throw invalid('Cấu hình AI không hợp lệ.');
   const model=typeof input.model==='string'?input.model.trim():'';
   if(!/^gemini-[a-zA-Z0-9._-]{1,100}$/.test(model))throw invalid('Tên model Gemini không hợp lệ.');
   if(input.apiKey!==undefined&&(typeof input.apiKey!=='string'||!/^\S{20,512}$/.test(input.apiKey.trim())))throw invalid('Khóa API Google không hợp lệ.');
   const current=await read(executor),apiKey=input.apiKey?.trim()||current.apiKey;
   const primary=input.primary??current.primary,openrouterModel=typeof input.openrouterModel==='string'?input.openrouterModel.trim():input.openrouterModel===undefined?current.openrouterModel:'',openrouterApiKey=typeof input.openrouterApiKey==='string'?input.openrouterApiKey.trim()||current.openrouterApiKey:current.openrouterApiKey;
   if(!['google','openrouter'].includes(primary)||typeof openrouterModel!=='string'||!/^([a-zA-Z0-9._-]+)\/[a-zA-Z0-9._:+-]{1,150}$/.test(openrouterModel))throw invalid('Dịch vụ hoặc model OpenRouter không hợp lệ.');
   if(input.openrouterApiKey!==undefined&&(typeof input.openrouterApiKey!=='string'||!/^\S{20,512}$/.test(input.openrouterApiKey.trim())))throw invalid('Khóa OpenRouter không hợp lệ.');
   const stored={model,primary,openrouterModel,...(apiKey?{encryptedKey:seal(apiKey)}:{}),...(openrouterApiKey?{encryptedRouterKey:seal(openrouterApiKey)}:{})};
   if(file){await mkdir(path.dirname(/* turbopackIgnore: true */ file),{recursive:true});const temporary=file+'.'+randomBytes(8).toString('hex')+'.tmp';try{await writeFile(/* turbopackIgnore: true */ temporary,JSON.stringify(stored),{mode:0o600,flag:'wx'});await rename(/* turbopackIgnore: true */ temporary,file);}finally{await unlink(/* turbopackIgnore: true */ temporary).catch(()=>{});}}
   if(executor)await executor.query('INSERT INTO ai_settings(id,value) VALUES (1,$1::jsonb) ON CONFLICT(id) DO UPDATE SET value=EXCLUDED.value',[JSON.stringify(stored)]);
   memory=stored;return {model,configured:Boolean(apiKey),primary,openrouterModel,openrouterConfigured:Boolean(openrouterApiKey)};
 }
 function save(input){const work=queue.then(()=>database?database.transaction(async tx=>{await tx.query('SELECT pg_advisory_xact_lock(73519621)');return persist(input,tx);}):persist(input));queue=work.catch(()=>{});return work;}
 return {read,status,save};
}
