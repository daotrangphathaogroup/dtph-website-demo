const invalid=()=>Object.assign(new Error('Câu hỏi tối đa 600 ký tự; lịch sử tối đa 8 tin nhắn.'),{status:400});
// Questions are untrusted input; never attach raw profiles or backend configuration.
export function validateAiChat(input){
 if(input===undefined)return {question:'',history:[]};
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['question','history'].includes(k))||typeof input.question!=='string'||!input.question.trim()||input.question.length>600||!Array.isArray(input.history)||input.history.length>8)throw invalid();
 const clean=value=>value.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[email đã ẩn]').replace(/(?:\+?84|0)(?:[\s().-]*\d){8,10}\b/g,'[SĐT đã ẩn]').replace(/sk-or-v1-[A-Za-z0-9_-]{10,}|AIza[A-Za-z0-9_-]{20,}|AQ\.[A-Za-z0-9._-]{20,}/g,'[khóa đã ẩn]').trim();
 const history=input.history.map(message=>{if(!message||!['user','assistant'].includes(message.role)||typeof message.text!=='string'||!message.text.trim()||message.text.length>(message.role==='user'?600:1500))throw invalid();return {role:message.role,text:clean(message.text)};});
 return {question:clean(input.question),history};
}
