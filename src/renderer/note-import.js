/* Research Desk v0.9.10.0 — local structured note import. */
var RDNoteImport = (() => {
"use strict";
const aliases={
 question:["研究目的","研究目标","Research Question","Research Questions"],
 theory:["理论背景","理论框架","Theoretical Background","Theoretical Framework"],
 sample:["样本和数据","数据与样本","Data and Sample","Sample and Data"],
 model:["研究方法","研究模型","方法与模型","Research Methods","Methodology"],
 identification:["计量识别","Identification Strategy"],
 findings:["主要结论","研究结论","核心结论","Main Findings","Results"],
 mechanism:["机制分析","Mechanism"],
 heterogeneity:["异质性检验","Heterogeneity"],
 limitations:["研究局限","局限性","Limitations"],
 inspiration:["个人启发","Research Implications"],
 usage:["综述素材","Literature Review Notes"],
 next:["后续行动","Next Steps"]
};
const str=x=>String(x??"");
function label(s){
 return str(s).normalize("NFKC").trim()
  .replace(/^#{1,6}\s*/,"").replace(/^[-+•]\s+/,"")
  .replace(/^\d{1,3}(?:[.、)]|\s+)\s*/,"")
  .replace(/^[一二三四五六七八九十]+[、.]\s*/,"")
  .replace(/^(?:\*\*|__|`)+|(?:\*\*|__|`)+$/g,"")
  .replace(/[:：]\s*$/,"").replace(/^(?:\*\*|__|`)+|(?:\*\*|__|`)+$/g,"").trim();
}
function norm(s){
 return label(s).toLocaleLowerCase().replace(/[\s\u3000·、,，;；。.!！?？:：_/\-（）()[\]【】]+/g,"");
}
function match(name,fields){
 const raw=label(name),n=norm(raw);
 // Exact stable IDs have priority. Bare keys and normalized labels must be unique.
 const exact=fields.filter(f=>f.id===raw);
 if(exact.length===1)return {id:exact[0].id,reason:"字段 ID"};
 const scoped=raw.match(/^(analysis|custom):(.+)$/);
 const candidates=fields.filter(f=>scoped?f.kind===scoped[1]&&(f.key===scoped[2]||norm(f.name)===norm(scoped[2])):raw===f.key||norm(f.name)===n);
 if(candidates.length===1)return {id:candidates[0].id,reason:"字段名称"};
 if(candidates.length>1)return {id:"",reason:"同名字段，请手动选择"};
 const related=fields.filter(f=>f.kind==="analysis"&&(!scoped||scoped[1]==="analysis")&&(aliases[f.key]||[]).some(x=>norm(x)===(scoped?norm(scoped[2]):n)));
 return related.length===1?{id:related[0].id,reason:"常见别名"}:{id:"",reason:related.length>1?"匹配不唯一":"未匹配"};
}
function stringify(x){
 if(x===null||x===undefined)return "";
 return typeof x==="string"?x:typeof x==="object"?JSON.stringify(x,null,2):String(x);
}
function unwrap(text){
 const t=text.replace(/^\uFEFF/,"").trim();
 const fence=t.match(/^(`{3,}|~{3,})[ \t]*(json|markdown|md)?[ \t]*\r?\n([\s\S]*?)\r?\n\1[ \t]*$/i);
 return fence?{text:fence[3],hint:(fence[2]||"").toLowerCase()}: {text:t,hint:""};
}
// Use JSON.parse with a small lexical pass to reject duplicate object keys,
// which native JSON.parse would otherwise silently discard.
function checkJSONKeys(text){
 const tokens=/"(?:\\[\s\S]|[^"\\])*"|[{}\[\]:,]|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/g;
 let stack=[],m;
 while((m=tokens.exec(text))){
   const x=m[0],top=stack[stack.length-1];
   if(x==="{")stack.push({object:true,keys:new Set(),expect:true});
   else if(x==="[")stack.push({object:false});
   else if(x==="}"||x==="]")stack.pop();
   else if(x===","&&top?.object)top.expect=true;
   else if(/^-?\d/.test(x)&&(!Number.isFinite(Number(x))||(Number.isInteger(Number(x))&&!Number.isSafeInteger(Number(x)))))
     throw Error("JSON 中存在超出安全数值范围的数字，请用双引号将该数字写成字符串后重试。");
   else if(x[0]==='"'&&top?.object&&top.expect){
     const k=JSON.parse(x);
     if(top.keys.has(k))throw Error("JSON 含重复字段："+k+"；请合并后重试。");
     top.keys.add(k);top.expect=false;
   }
 }
}
function jsonRows(text,fields){
 let obj;try{obj=JSON.parse(text);}catch(e){throw Error("JSON 格式不正确："+e.message);}
 checkJSONKeys(text);
 if(!obj||typeof obj!=="object"||Array.isArray(obj))throw Error("JSON 应为包含字段名称或 ID 的对象，而非多篇文献数组。");
 const rows=[];
 function add(name,value){rows.push({name,value:stringify(value),...match(name,fields)});}
 for(const [k,val] of Object.entries(obj)){
   // Support the plugin's existing analysis/custom containers, or a fields envelope.
   // A real template field named analysis/custom/fields takes precedence.
   if(!match(k,fields).id&&["analysis","custom","fields"].includes(k)&&val&&typeof val==="object"&&!Array.isArray(val)){
     for(const [a,b] of Object.entries(val))add(k==="fields"||a.includes(":")?a:k+":"+a,b);
   }else add(k,val);
 }
 return rows;
}
function markdownRows(text,fields){
 const lines=text.replace(/\r\n?/g,"\n").split("\n"),rows=[];
 let current=null,preamble=[],fence=null;
 function emit(block){if(block)rows.push({name:block.name,value:block.body.join("\n").replace(/^(?:[ \t]*\n)+|(?:\n[ \t]*)+$/g,""),...match(block.name,fields)});}
 function open(name,level,tail=""){
   if(current)emit(current);
   else if(preamble.join("\n").trim())emit({name:"未归属文本",body:preamble});
   preamble=[];current={name:label(name),level,body:tail?[tail]:[]};
 }
 function append(line){(current?current.body:preamble).push(line);}
 for(let i=0;i<lines.length;i++){
   const line=lines[i];
   const marker=line.match(/^\s*(`{3,}|~{3,})(.*)$/);
   if(fence){append(line);if(marker&&marker[1][0]===fence[0]&&marker[1].length>=fence.length&&!marker[2].trim())fence=null;continue;}
   if(marker){fence=marker[1];append(line);continue;}
   if(line.trim()&&i+1<lines.length&&/^\s{0,3}(?:=+|-+)\s*$/.test(lines[i+1])&&match(line,fields).id){
     open(line,lines[i+1].trim()[0]==="="?1:2);current.matched=true;i++;continue;
   }
   const heading=line.match(/^\s{0,3}(#{1,6})[ \t]+(.+?)\s*$/);
   if(heading){
     const name=label(heading[2].replace(/[ \t]+#+[ \t]*$/,"")),m=match(name,fields),level=heading[1].length;
     // Nested non-field headings are part of the current field, not separate records.
     if(current&&current.matched&&level>current.level&&!m.id){append(line);continue;}
     open(name,level);current.matched=!!m.id;continue;
   }
   // AI often uses bold labels or numbered labels instead of ATX headings.
   const bold=line.match(/^\s*(?:(?:[-+*]|\d+[.)、])\s+)?(?:\*\*|__)(.+?)(?:\*\*|__)\s*[:：]?\s*(.*)$/);
   if(bold){
     const name=label(bold[1]),m=match(name,fields);
     if(m.id||(!bold[2]&&name.length<=100)||(/[:：]$/.test(bold[1])&&name.length<=100)){
       open(name,2,bold[2]);current.matched=!!m.id;continue;
     }
   }
   const colon=line.match(/^\s*(?:(?:[-+*]|\d+[.)、])\s*)?([^：:\n]{1,100})[：:]\s*(.*)$/);
   if(colon&&match(colon[1],fields).id){
     open(colon[1],2,colon[2]);current.matched=true;continue;
   }
   append(line);
 }
 if(current)emit(current);
 else if(preamble.join("\n").trim())emit({name:"未归属文本",body:preamble});
 return rows;
}
function parse(raw,fields,format="auto"){
 if(str(raw).length>2_000_000)throw Error("单次导入最多支持 200 万字符，请拆分后导入。");
 const u=unwrap(str(raw));if(!u.text.trim())throw Error("请先粘贴笔记内容。");
 let mode=format==="auto"?(u.hint==="json"?"json":u.hint==="markdown"||u.hint==="md"?"markdown":/^\s*[{[]/.test(u.text)?"json":"markdown"):format;
 let text=u.text,extra=[];
 // Allow a single fenced JSON response surrounded by AI prose; never guess between multiple blocks.
 if(format==="auto"&&!u.hint&&!/^\s*[{[]/.test(text)){
   const blocks=[...text.matchAll(/(?:^|\n)[ \t]*(`{3,}|~{3,})[ \t]*json[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*\1[ \t]*(?=\n|$)/gi)];
   if(blocks.length===1){
     const b=blocks[0],before=text.slice(0,b.index).trim(),after=text.slice(b.index+b[0].length).trim();
     extra=[before,after].filter(Boolean).map(value=>({name:"JSON 外部说明",value,id:"",reason:"未匹配"}));
     mode="json";text=b[2];
   }else if(blocks.length>1)throw Error("检测到多个 JSON 代码块，请选择其中一个单篇文献笔记再导入。");
 }
 const rows=mode==="json"?[...jsonRows(text,fields),...extra]:markdownRows(text,fields);
 if(!rows.length)throw Error("未找到可导入的内容。");
 if(rows.length>500)throw Error("单次导入最多 500 个内容区块，请拆分后导入。");
 const counts=new Map();for(const r of rows)if(r.id&&r.value.trim())counts.set(r.id,(counts.get(r.id)||0)+1);
 return {format:mode,rows:rows.map(r=>({...r,duplicate:!!r.id&&counts.get(r.id)>1}))};
}
function valueOf(note,f){return str((f.kind==="analysis"?note.analysis:note.custom)?.[f.key]);}
function validate(f,val,old){
 if(f.type!=="textarea"&&/[\r\n]/.test(val))throw Error("此字段为单行输入，无法保留换行；请选择多行文本字段。");
 if(f.type==="number"&&val&&(!/^-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(val)||!Number.isFinite(Number(val))))throw Error("请输入有效数字。");
 if(f.type==="date"&&val){
   const d=new Date(val+"T00:00:00Z");
   if(!/^\d{4}-\d{2}-\d{2}$/.test(val)||!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==val)throw Error("日期必须为有效的 YYYY-MM-DD。");
 }
 if(f.type==="select"&&val&&val!==old&&!(f.options||[]).includes(val))throw Error("内容不属于该字段的可选项。");
 return val;
}
function initial(rows,fields,note){
 const map=new Map(fields.map(f=>[f.id,f]));
 return rows.map(r=>({...r,target:r.id,action:r.id&&!r.duplicate&&r.value.trim()&&!valueOf(note,map.get(r.id)).trim()?"fill":"skip"}));
}
function plan(rows,fields,note){
 const map=new Map(fields.map(f=>[f.id,f])),counts=new Map();
 const result=rows.map(r=>{
   const f=map.get(r.target),old=f?valueOf(note,f):"",out={...r,old,next:old,status:"skip",message:"不导入"};
   if(!f){out.message=r.target?"目标字段已不存在":"未匹配，可手动选择";if(r.action!=="skip")out.status="error";return out;}
   if(r.action==="skip")return out;
   if(!["fill","append","replace"].includes(r.action))return {...out,status:"error",message:"未知写入方式"};
   if(!r.value.trim())return {...out,message:"空内容不会清空笔记"};
   if(r.action==="fill"&&old.trim())return {...out,message:"已有内容，保留原笔记"};
   if(r.action==="append"&&old.trim()&&!["textarea","text"].includes(f.type))return {...out,status:"error",message:"此字段类型不能追加，请选择替换或跳过"};
   if(r.action==="append"&&old.trim()&&f.type==="text")return {...out,status:"error",message:"单行文本不能无损追加，请选择替换或跳过"};
   let next=r.action==="append"&&old.trim()?old+"\n\n"+r.value:r.value;
   if(["number","date","select"].includes(f.type))next=next.trim();
   try{validate(f,next,old);}catch(err){return {...out,status:"error",message:err.message};}
   if(old===next)return {...out,message:"内容相同，无需修改"};
   counts.set(f.id,(counts.get(f.id)||0)+1);
   return {...out,next,status:"write",message:old.trim()?(r.action==="append"?"追加":"替换已有内容"):"填充空白字段"};
 });
 return result.map(r=>r.status==="write"&&counts.get(r.target)>1?{...r,status:"error",message:"多个区块将写入同一字段，请只保留一个。"}:r);
}
function apply(note,planned,fields){
 if(planned.some(r=>r.status==="error"))throw Error("请先处理预览中的冲突与格式错误。");
 const draft=JSON.parse(JSON.stringify(note)),map=new Map(fields.map(f=>[f.id,f]));
 for(const r of planned.filter(x=>x.status==="write")){
   const f=map.get(r.target);if(!f)throw Error("目标字段已不存在");
   const obj=f.kind==="analysis"?(draft.analysis??={}):(draft.custom??={});
   obj[f.key]=r.next;
 }
 return draft;
}
return {parse,match,initial,plan,apply,valueOf};
})();
