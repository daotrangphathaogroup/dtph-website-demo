import {handleRequest} from '../server/next-handler.mjs';
import sharp from 'sharp';
const png=await sharp({create:{width:30,height:40,channels:3,background:'#ab2933'}}).png().toBuffer();
export function validValues(overrides={}){return {avatar:'data:image/png;base64,'+png.toString('base64'),name:'Huynh đệ thử',gender:'Nam',birthday:'2000-02-29',address:'Tân Hạnh',team:1,phone:'0901234567',...overrides};}
export function memoryStorage(){const images=new Map();return {images,async put(key,bytes){images.set(key,bytes);},async get(key){return images.get(key);}};}

export function staffClient(app,_db){return async(path,method='GET',body,cookie)=>{const response=await handleRequest(app,new Request('http://127.0.0.1:5173/api'+path,{method,headers:{Origin:'http://127.0.0.1:5173',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined}));return {status:response.status,body:response.headers.get('content-type')?.includes('application/json')?await response.json():null,cookie:response.headers.getSetCookie().find(c=>c.startsWith('ph_staff_session='))?.split(';')[0]};};}
