/* 智研 Zotero Workbench. UI-only layer; metadata comes directly from Zotero. */
var ResearchDesk = (() => {
"use strict";
let D={
  db:RDCore.emptyDB(),items:[],errors:[],view:"home",
  search:"",category:"",chapter:"",project:"",status:"",library:"",
  current:null,writing:false,viewMode:"list",collapsed:false,pageNo:1,pageSize:20,
  collections:[],libraries:[],collectionID:null,includeChildren:true, // collectionID 现为 8 位集合 key
  selectedProject:"",selectedSection:"",noteQuery:"",selectedNote:"",exportPath:"",exportMessage:"",exportScope:"all",
  openFolders:new Set(), templateExportOnly:true, inlineEdit:"", noteStatus:"", notePriority:"", noteSort:"updated", matrixQuery:"",selectedMatrix:""
};
let editTimer=null, rdSaveFailed=false, rdPendingWrites=0, rdAllowClose=false;
let rd16Session=null;

// Reader calls can arrive before init() has completed, or while a previous
// excerpt is awaiting classification. Keep every payload on the window.
let rdReady=false, rdOpeningExcerpt=false;
function rdDebug(where,e){
 try{RDCore.getZotero().debug("[researchdesk] "+where+": "+String(e?.stack||e));}
 catch(_){try{console.error(e)}catch(__){}}
}
const $=q=>document.querySelector(q);
const all=q=>Array.from(document.querySelectorAll(q));
const escapeHTML=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const v=(n)=>escapeHTML(n);

// v0.9.2: UI-only pane preferences. Never write into research data or history.
const rd092IconPaths={"home": "<path d=\"M3.5 10.5 12 3.6l8.5 6.9v8.3a1.6 1.6 0 0 1-1.6 1.6H5.1a1.6 1.6 0 0 1-1.6-1.6z\" fill=\"currentColor\" fill-opacity=\".12\"/><path d=\"M9 20.4v-7h6v7\"/>", "folder": "<path d=\"M3 7a2 2 0 0 1 2-2h4.4l2.1 2.3H19a2 2 0 0 1 2 2V19a1.8 1.8 0 0 1-1.8 1.8H4.8A1.8 1.8 0 0 1 3 19z\" fill=\"currentColor\" fill-opacity=\".13\"/><path d=\"M3 10h18\"/>", "folderOpen": "<path d=\"M3.3 17V7.1a2 2 0 0 1 2-2H9l2 2.2h7.6a1.5 1.5 0 0 1 1.5 1.5v2.3\"/><path d=\"M5.3 11h14.9a1.5 1.5 0 0 1 1.4 2l-2.1 6.1a2 2 0 0 1-1.9 1.4H4.9a1.6 1.6 0 0 1-1.5-2.1z\" fill=\"currentColor\" fill-opacity=\".16\"/>", "project": "<rect x=\"5.5\" y=\"6.5\" width=\"15\" height=\"14\" rx=\"2.4\" fill=\"currentColor\" fill-opacity=\".12\"/><path d=\"M17 6.5V5.4A2.4 2.4 0 0 0 14.6 3H5.4A2.4 2.4 0 0 0 3 5.4v9.2A2.4 2.4 0 0 0 5.4 17M9 11h8M9 15h5\"/>", "notes": "<rect x=\"4\" y=\"3\" width=\"16\" height=\"18\" rx=\"3\" fill=\"currentColor\" fill-opacity=\".10\"/><path d=\"M8 8h8M8 12h8M8 16h5\"/>", "matrix": "<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"3\" fill=\"currentColor\" fill-opacity=\".09\"/><path d=\"M3 9h18M3 15h18M9 3v18M15 3v18\"/>", "idea": "<path d=\"M8 16c0-2.5-3-3.5-3-7a7 7 0 0 1 14 0c0 3.5-3 4.5-3 7z\" fill=\"currentColor\" fill-opacity=\".12\"/><path d=\"M9 19h6M10.5 21h3\"/>", "fields": "<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"3\"/><path d=\"M9 3v18M9 9h12M9 15h12\" /><path d=\"M4 4h4v16H4z\" fill=\"currentColor\" fill-opacity=\".12\" stroke=\"none\"/>", "download": "<path d=\"M12 3v12m-5-5 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3\"/>", "settings": "<path d=\"M4 6h16M4 12h16M4 18h16\"/><circle cx=\"9\" cy=\"6\" r=\"2.3\" fill=\"white\"/><circle cx=\"15\" cy=\"12\" r=\"2.3\" fill=\"white\"/><circle cx=\"10\" cy=\"18\" r=\"2.3\" fill=\"white\"/>", "library": "<rect x=\"3\" y=\"4\" width=\"5\" height=\"16\" rx=\"1.6\" fill=\"currentColor\" fill-opacity=\".12\"/><rect x=\"9.5\" y=\"4\" width=\"5\" height=\"16\" rx=\"1.6\" fill=\"currentColor\" fill-opacity=\".12\"/><path d=\"m16 5 3.4-1 3.1 15-3.4 1z\" fill=\"currentColor\" fill-opacity=\".12\"/>", "document": "<path d=\"M6 3.5h8l5 5V19a1.8 1.8 0 0 1-1.8 1.8H6A1.8 1.8 0 0 1 4.2 19V5.3A1.8 1.8 0 0 1 6 3.5z\" fill=\"currentColor\" fill-opacity=\".11\"/><path d=\"M14 3.5V9h5M8 13h7M8 16.5h7\"/>", "chevron": "<path d=\"m9 5 7 7-7 7\"/>", "down": "<path d=\"m5 9 7 7 7-7\"/>", "menu": "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"3\"/><path d=\"M9 4v16M5.5 8h1M5.5 12h1\"/>", "refresh": "<path d=\"M20 8a8 8 0 1 0 .4 7M20 3v5h-5\"/>", "close": "<path d=\"m6 6 12 12M18 6 6 18\"/>", "plus": "<path d=\"M12 5v14M5 12h14\"/>"};
function rdIcon(name){
 return `<svg class="rd092-icon" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${rd092IconPaths[name]||""}</svg>`;
}
const rd092Defaults={folder:300,project:190,chapter:280,note:285,matrix:185};
const rd092Pref="extensions.researchdesk.ui.paneWidths.v1";
let rd092Widths={...rd092Defaults},rd092Drag=null,rd092Observer=null,rd092NavManual=null;
const rd092FoldedSections=new Set(),rd092Scroll=new Map();
function rd092LoadWidths(){
 let raw="";
 try{raw=RDCore.getZotero().Prefs?.get(rd092Pref,true)||"";}catch(_){}
 if(!raw)try{raw=window.localStorage.getItem(rd092Pref)||"";}catch(_){}
 try{const o=JSON.parse(raw);for(const key of Object.keys(rd092Defaults)){
   const n=Number(o[key]);if(Number.isFinite(n)&&n>=120&&n<=1200)rd092Widths[key]=n;
 }}catch(_){}
}
function rd092SaveWidths(){
 const value=JSON.stringify(rd092Widths);
 try{const prefs=RDCore.getZotero().Prefs;if(prefs){prefs.set(rd092Pref,value,true);return;}}catch(_){}
 try{window.localStorage.setItem(rd092Pref,value);}catch(_){}
}
function rd092Grip(key,label){
 return `<div class="rd092-grip" data-pane-grip="${key}" role="separator" aria-label="${v(label)}" aria-orientation="vertical" tabindex="0" title="拖动调整宽度；双击恢复默认；方向键微调"><span></span></div>`;
}
function rd10Fold(title,body,open=false,id=""){
 return `<details class="note-optional rd10-fold" ${id?`id="${v(id)}"`:""} ${open?"open":""}>
 <summary>${v(title)}</summary><div class="note-optional-content">${body}</div></details>`;
}

function rd092More(label,content){
 return `<span class="rd092-more"><button type="button" class="button small rd11-menu-trigger" aria-expanded="false" aria-haspopup="true">${v(label)} ${rdIcon("down")}</button><span class="rd11-menu-source" hidden><div class="rd092-menu">${content}</div></span></span>`;
}

function rd092Layout(priority=rd092Drag?.key){
 const box=$(".rd092-split");
 if(!box||!box.dataset)return;
 const width=box.clientWidth;if(!width)return;
 const type=box.dataset.split;
 const stacked=width<560,compact=type==="project"&&!stacked&&(box.classList.contains("rd10-project")||width<890);
 if(box.classList.contains("rd092-stacked")!==stacked)box.classList.toggle("rd092-stacked",stacked);
 if(box.classList.contains("rd092-project-compact")!==compact)box.classList.toggle("rd092-project-compact",compact);
 const clamp=(n,min,max)=>Math.max(min,Math.min(n,Math.max(min,max)));
 const budget=width-16;
 let sizes={};
 if(!stacked){
  if(type==="project"){
    if(compact)sizes.chapter=clamp(rd092Widths.chapter,170,width-8-300);
    else{
      // Prefer the last user-dragged pane, while retaining a useful detail region.
      const detail=340,pm=160,cm=175;
      if(priority==="project"){
        sizes.project=clamp(rd092Widths.project,pm,budget-detail-cm);
        sizes.chapter=clamp(rd092Widths.chapter,cm,budget-detail-sizes.project);
      }else{
        sizes.chapter=clamp(rd092Widths.chapter,cm,budget-detail-pm);
        sizes.project=clamp(rd092Widths.project,pm,budget-detail-sizes.chapter);
      }
    }
  }else{
    const key={library:"folder",notes:"note",matrices:"matrix"}[type];
    if(key)sizes[key]=clamp(rd092Widths[key],type==="matrices"?140:170,width-8-(type==="matrices"?340:300));
  }
 }
 for(const [key,n] of Object.entries(sizes)){
  const px=Math.round(n)+"px";if(box.style.getPropertyValue("--rd092-"+key)!==px)box.style.setProperty("--rd092-"+key,px);
  const grip=box.querySelector(`[data-pane-grip="${key}"]`);
  if(grip){const setA=(a,x)=>{x=String(x);if(grip.getAttribute(a)!==x)grip.setAttribute(a,x);};setA("aria-valuemin",key==="project"?160:key==="matrix"?140:170);setA("aria-valuemax",Math.round(width-308));setA("aria-valuenow",Math.round(n));}
 }
}
function rd092PaneDown(ev){
 const grip=ev.target.closest?.("[data-pane-grip]");if(!grip||ev.button!==0)return;
 const pane=grip.previousElementSibling;if(!pane)return;
 ev.preventDefault();ev.stopPropagation();
 const key=grip.dataset.paneGrip;
 rd092Drag={key,grip,x:ev.clientX,w:pane.getBoundingClientRect().width,old:{...rd092Widths}};
 grip.classList.add("dragging");document.documentElement.classList.add("rd092-resizing");
 try{grip.setPointerCapture(ev.pointerId);}catch(_){}
}
function rd092PaneMove(ev){
 const d=rd092Drag;if(!d)return;
 rd092Widths[d.key]=Math.max(120,Math.min(1200,d.w+ev.clientX-d.x));rd092Layout();
}
function rd092PaneEnd(cancel=false){
 const d=rd092Drag;rd092Drag=null;if(!d)return;
 if(cancel)rd092Widths=d.old;
 else{
  const box=d.grip.closest(".rd092-split");
  if(box){
   // Remember effective widths after clamping, not a width that squeezed the other pane.
   for(const g of box.querySelectorAll("[data-pane-grip]")){
    if(g.getBoundingClientRect().width&&g.previousElementSibling)
     rd092Widths[g.dataset.paneGrip]=Math.round(g.previousElementSibling.getBoundingClientRect().width);
   }
  }rd092SaveWidths();
 }
 d.grip.classList.remove("dragging");document.documentElement.classList.remove("rd092-resizing");rd092Layout();
}
function rd092PaneKey(ev){
 const grip=ev.target.closest?.("[data-pane-grip]");if(!grip||!["ArrowLeft","ArrowRight","Home"].includes(ev.key))return;
 ev.preventDefault();ev.stopPropagation();
 const key=grip.dataset.paneGrip,w=grip.previousElementSibling.getBoundingClientRect().width;
 rd092Widths[key]=ev.key==="Home"?rd092Defaults[key]:Math.max(120,Math.min(1200,w+(ev.key==="ArrowRight"?1:-1)*(ev.shiftKey?40:16)));
 rd092Layout(key);rd092Widths[key]=Math.round(grip.previousElementSibling.getBoundingClientRect().width);rd092SaveWidths();
}
function rd092PaneReset(ev){
 const grip=ev.target.closest?.("[data-pane-grip]");if(!grip)return;
 rd092Widths[grip.dataset.paneGrip]=rd092Defaults[grip.dataset.paneGrip];rd092Layout();rd092SaveWidths();
}
function rd092NavUpdate(){
 const shell=$("#rd-shell");
 if(!shell||!shell.classList||typeof window.innerWidth!=="number")return;
 shell.classList.toggle("folded",rd092NavManual??true);
 const toggle=$("#nav-toggle");if(toggle?.setAttribute)toggle.setAttribute("aria-expanded",String(!shell.classList.contains("folded")));
}

let rd11Menu=null;
function rd11CloseMenu(focus=false){
 const a=rd11Menu;if(!a)return;
 rd11Menu=null;
 a.trigger.setAttribute("aria-expanded","false");
 a.panel.classList.remove("rd11-menu-live");
 a.panel.removeAttribute("style");
 if(a.source.isConnected)a.source.appendChild(a.panel);
 else a.panel.remove();
 if(focus&&a.trigger.isConnected)a.trigger.focus();
}
function rd11PositionMenu(){
 const a=rd11Menu;if(!a)return;
 const layer=$("#rd11-menu-layer");
 if(!layer||!a.trigger.isConnected||!a.trigger.getClientRects().length||$("#rd-confirm-root")){
   rd11CloseMenu();return;
 }
 const bounds=layer.getBoundingClientRect(),r=a.trigger.getBoundingClientRect();
 // Convert the anchor's measured client rect into the actual HTML layer's
 // local CSS coordinates. This also handles window scaling / CSS zoom.
 const width=layer.clientWidth,height=layer.clientHeight;
 if(!width||!height||!bounds.width||!bounds.height){rd11CloseMenu();return;}
 const sx=bounds.width/width,sy=bounds.height/height;
 const x=(r.left-bounds.left)/sx,right=(r.right-bounds.left)/sx;
 const y=(r.top-bounds.top)/sy,bottom=(r.bottom-bounds.top)/sy;
 if(right<0||x>width||bottom<0||y>height){rd11CloseMenu();return;}
 // If the anchor has been scrolled out of a clipped ancestor, close instead
 // of leaving a detached menu in view.
 for(let p=a.trigger.parentElement;p&&p!==$("#rd-shell");p=p.parentElement){
   const c=window.getComputedStyle(p),b=p.getBoundingClientRect();
   if((/auto|scroll|hidden|clip/.test(c.overflowY)&&(r.bottom<=b.top||r.top>=b.bottom))||
      (/auto|scroll|hidden|clip/.test(c.overflowX)&&(r.right<=b.left||r.left>=b.right))){
      rd11CloseMenu();return;
   }
 }
 const pad=8,gap=4,m=a.panel;
 m.style.left="0px";m.style.top="0px";
 m.style.maxWidth=Math.max(1,width-pad*2)+"px";
 m.style.maxHeight="none";
 const w=m.offsetWidth,desired=m.offsetHeight;
 const below=Math.max(0,height-bottom-pad-gap),above=Math.max(0,y-pad-gap);
 const down=desired<=below||below>=above;
 m.style.maxHeight=Math.max(1,down?below:above)+"px";
 const h=m.offsetHeight;
 // Left-align under the button whenever possible; right-align near the edge.
 const left=Math.max(pad,Math.min(x,width-pad-w));
 const top=down?bottom+gap:y-gap-h;
 m.style.left=Math.round(left)+"px";
 m.style.top=Math.round(Math.max(pad,Math.min(top,height-pad-h)))+"px";
}
function rd11OpenMenu(trigger){
 if(rd11Menu?.trigger===trigger){rd11CloseMenu(true);return;}
 rd11CloseMenu();
 if($("#rd-confirm-root"))return;
 const source=trigger.parentElement.querySelector(".rd11-menu-source");
 const panel=source?.querySelector(".rd092-menu"),layer=$("#rd11-menu-layer");
 if(!panel||!layer)return;
 rd11Menu={trigger,source,panel};
 trigger.setAttribute("aria-expanded","true");
 panel.classList.add("rd11-menu-live");layer.appendChild(panel);
 rd11PositionMenu();
}

function rd092Init(){
 rd092LoadWidths();rd092NavUpdate();
 document.addEventListener("pointerdown",rd092PaneDown);
 document.addEventListener("pointermove",rd092PaneMove);
 document.addEventListener("pointerup",()=>rd092PaneEnd());
 document.addEventListener("pointercancel",()=>rd092PaneEnd(true));
 document.addEventListener("dblclick",rd092PaneReset);
 document.addEventListener("keydown",rd092PaneKey);
 window.addEventListener("resize",()=>{rd092NavUpdate();rd092Layout();});
 if(typeof ResizeObserver!=="undefined"){
   rd092Observer=new ResizeObserver(()=>rd092Layout());
   const content=$("#rd-content");if(content)rd092Observer.observe(content);
 }

 // Handle explicit trigger clicks before the normal command dispatcher.
 document.addEventListener("click",ev=>{
   const target=ev.target,trigger=target.closest?.(".rd11-menu-trigger");
   if(trigger){
     ev.preventDefault();ev.stopImmediatePropagation();
     rd11OpenMenu(trigger);return;
   }
   if(rd11Menu&&!rd11Menu.panel.contains(target))rd11CloseMenu();
 },true);
 document.addEventListener("scroll",ev=>{
   if(rd11Menu&&!rd11Menu.panel.contains(ev.target))rd11PositionMenu();
 },true);
 window.addEventListener("resize",rd11PositionMenu);
 document.addEventListener("keydown",ev=>{
   if(ev.key!=="Escape"||!rd11Menu)return;
   rd11CloseMenu(true);ev.preventDefault();ev.stopImmediatePropagation();
 },true);
}
const rd092ScrollSelectors=[".folder-scroller",".project-nav-list",".section-tree-list",".rd-note-items",".rd080-matrix-list",".rd20-matrix-items"];
function rd092BeforeRender(){
 rd11CloseMenu();
 const content=$("#rd-content");if(!content?.dataset)return;
 const old=content.dataset.rd092View;
 if(old)for(const sel of rd092ScrollSelectors){const el=$(sel);if(el)rd092Scroll.set(old+sel,el.scrollTop);}
}
function rd092AfterRender(){
 const content=$("#rd-content");if(!content?.dataset)return;
 content.dataset.rd092View=D.view;
 content.classList.toggle("rd092-compact-view",["library","workspace","notes","matrices"].includes(D.view));
 rd092Layout();
 for(const sel of rd092ScrollSelectors){const el=$(sel);if(el)el.scrollTop=rd092Scroll.get(D.view+sel)||0;}
}


const HTML_NS = "http://www.w3.org/1999/xhtml";
function mountHTML(container, markup) {
  if(rd11Menu&&(container.contains(rd11Menu.trigger)||container.contains(rd11Menu.panel)))rd11CloseMenu();
  // In Zotero's XML/XUL windows, setting innerHTML directly can create
  // non-HTML elements, which render as a long, unstyled inline text run.
  // Parse in a true HTMLDocument, then import into the Zotero window.
  const parsed = new DOMParser().parseFromString(
    "<!doctype html><html><body>" + markup + "</body></html>", "text/html"
  );
  const nodes = document.createDocumentFragment();
  for (const child of Array.from(parsed.body.childNodes)) {
    nodes.appendChild(document.importNode(child, true));
  }
  container.replaceChildren(nodes);
}

// ── v0.9.7: DOM 局部更新 ───────────────────────────────────────────────────
// 把新标记解析成目标树，与现有 DOM 逐节点比对，只改有差异的属性、文本与子节点。
// 带 id / data-key / data-id 等标识的节点按标识匹配，列表增删、重排时其余节点原样保留。
// 任何异常都会退回 mountHTML 整块替换。
const RD_KEY_ATTRS=["id","data-key","data-id","data-paper","data-section","data-field"];
const RD_KEEP_CLASSES=["rd092-stacked","rd092-project-compact"];
const rdPatchStats={patched:0,fallback:0};
function rdNodeKey(n){
  if(!n||n.nodeType!==1)return null;
  for(const a of RD_KEY_ATTRS){const x=n.getAttribute(a);if(x)return n.localName+"|"+a+"="+x+"|"+(n.getAttribute("data-action")||"");}
  return null;
}
function rdSameKind(a,b){
  if(a.nodeType!==b.nodeType)return false;
  if(a.nodeType!==1)return true;
  return a.localName===b.localName&&rdNodeKey(a)===rdNodeKey(b);
}
function rdSyncAttrs(live,t){
  const isGrip=live.hasAttribute("data-pane-grip");
  const isSplit=live.classList.contains("rd092-split");
  const isDetails=live.localName==="details";
  for(const a of Array.from(t.attributes)){
    const name=a.name,val=a.value;
    if(isDetails&&name==="open")continue;                 // 保留用户手动展开/折叠
    if(isSplit&&name==="style")continue;                   // 分栏宽度由布局代码写入
    if(isGrip&&name.startsWith("aria-value"))continue;     // 分隔条 aria 由布局代码写入
    if(name==="class"){
      const want=new Set(val.split(/\s+/).filter(Boolean));
      for(const k of RD_KEEP_CLASSES)if(live.classList.contains(k))want.add(k);
      const cur=new Set(Array.from(live.classList));
      let same=want.size===cur.size;if(same)for(const k of want)if(!cur.has(k)){same=false;break;}
      if(!same)live.setAttribute("class",Array.from(want).join(" "));
      continue;
    }
    if(live.getAttribute(name)!==val)live.setAttribute(name,val);
  }
  for(const a of Array.from(live.attributes)){
    const name=a.name;
    if(t.hasAttribute(name))continue;
    if(isDetails&&name==="open")continue;
    if(isSplit&&name==="style")continue;
    if(isGrip&&name.startsWith("aria-value"))continue;
    if(name==="class"){
      const keep=RD_KEEP_CLASSES.filter(k=>live.classList.contains(k));
      if(keep.length){if(live.getAttribute("class")!==keep.join(" "))live.setAttribute("class",keep.join(" "));}
      else live.removeAttribute("class");
      continue;
    }
    live.removeAttribute(name);
  }
}
function rdSyncFormState(live,t){
  const tag=live.localName,focused=document.activeElement===live;
  if(tag==="input"){
    const type=(t.getAttribute("type")||"text").toLowerCase();
    if(type==="checkbox"||type==="radio"){const want=t.hasAttribute("checked");if(live.checked!==want)live.checked=want;}
    else if(type!=="file"&&!focused){const want=t.getAttribute("value")||"";if(live.value!==want)live.value=want;}
  }else if(tag==="textarea"){
    const want=t.textContent||"";
    if(live.defaultValue!==want)live.defaultValue=want;
    if(!focused&&live.value!==want)live.value=want;
  }
}
function rdSyncSelect(live,t){
  if(document.activeElement===live)return;
  const opts=Array.from(t.querySelectorAll("option"));
  const sel=opts.find(o=>o.hasAttribute("selected"))||opts[0];
  if(sel&&live.value!==sel.getAttribute("value")&&sel.hasAttribute("value"))live.value=sel.getAttribute("value");
}
function rdPatchNode(live,t){
  if(live.nodeType!==1){if(live.nodeValue!==t.nodeValue)live.nodeValue=t.nodeValue;return;}
  rdSyncAttrs(live,t);
  const tag=live.localName;
  if(tag==="textarea"){rdSyncFormState(live,t);return;}
  rdPatchChildren(live,t);
  if(tag==="input")rdSyncFormState(live,t);
  else if(tag==="select")rdSyncSelect(live,t);
}
function rdPatchChildren(live,target){
  const tKids=Array.from(target.childNodes),lKids=Array.from(live.childNodes);
  const tKeys=new Set();
  for(const k of tKids){const key=rdNodeKey(k);if(key)tKeys.add(key);}
  const keyed=new Map(),dupKeys=new Set();
  for(const k of lKids){const key=rdNodeKey(k);if(!key)continue;if(keyed.has(key))dupKeys.add(key);else keyed.set(key,k);}
  const queue=lKids.filter(k=>{const key=rdNodeKey(k);return !key||!tKeys.has(key)||dupKeys.has(key);});
  const used=new Set(),ordered=[],pending=[];
  const seenT=new Set();
  for(const t of tKids){
    const key=rdNodeKey(t);
    let node=null;
    if(key&&!dupKeys.has(key)&&!seenT.has(key)&&keyed.has(key)&&!used.has(keyed.get(key)))node=keyed.get(key);
    else if(queue.length&&rdSameKind(queue[0],t)&&!(rdNodeKey(queue[0])&&keyed.get(rdNodeKey(queue[0]))===queue[0]&&tKeys.has(rdNodeKey(queue[0]))&&!dupKeys.has(rdNodeKey(queue[0]))))node=queue.shift();
    if(key)seenT.add(key);
    if(node){used.add(node);pending.push([node,t]);ordered.push(node);}
    else ordered.push(document.importNode(t,true));
  }
  for(const k of lKids)if(!used.has(k)&&k.parentNode===live)live.removeChild(k);
  let cur=live.firstChild;
  for(const n of ordered){
    if(n===cur)cur=cur.nextSibling;
    else live.insertBefore(n,cur);
  }
  for(const [n,t] of pending)rdPatchNode(n,t);
}
function patchHTML(container,markup){
  if(rd11Menu&&(container.contains(rd11Menu.trigger)||container.contains(rd11Menu.panel)))rd11CloseMenu();
  try{
    const parsed=new DOMParser().parseFromString("<!doctype html><html><body>"+markup+"</body></html>","text/html");
    rdPatchChildren(container,parsed.body);
    rdPatchStats.patched++;
  }catch(err){
    rdPatchStats.fallback++;
    try{console.warn("[ResearchDesk] patchHTML fallback:",err);}catch(_){}
    mountHTML(container,markup);
  }
}

const short=(s,n=90)=>{let text=String(s||"");return text.length>n?text.slice(0,n)+"…":text};

// ── v0.9.6: 轻量 Markdown 渲染（只用于“自由笔记”的阅读视图）──────────────────
// 安全原则：先整体 HTML 转义，再在转义后的文本上套用语法；不放行任何原始 HTML，
// 链接只允许 http(s)/mailto。不修改存储的原文，导出 Markdown 仍是原始文本。
function rdMdInline(raw){
  const stash=[];
  const hold=html=>{stash.push(html);return "\u0000"+(stash.length-1)+"\u0001";};
  let t=escapeHTML(String(raw||"").replace(/[\u0000\u0001]/g,""));
  // 行内代码最先抽出，内容不再参与其他语法
  t=t.replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g,(m,q,code)=>hold("<code>"+code.trim()+"</code>"));
  // 链接 [文字](地址)；地址已被转义，引号无法逃出属性
  t=t.replace(/\[([^\]\n]+)\]\(([^)\s]+)(?:\s+&quot;[^)]*?&quot;)?\)/g,(m,label,url)=>{
    if(!/^(https?:\/\/|mailto:)/i.test(url))return m;
    return hold('<a href="'+url+'" class="rd-md-link" data-rd-href="'+url+'" rel="noopener noreferrer">'+label+'</a>');
  });
  // 自动链接 <https://…>（尖括号已被转义为 &lt; &gt;）
  t=t.replace(/&lt;(https?:\/\/[^\s&]+(?:&amp;[^\s&]+)*)&gt;/gi,(m,url)=>
    hold('<a href="'+url+'" class="rd-md-link" data-rd-href="'+url+'" rel="noopener noreferrer">'+url+'</a>'));
  t=t.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g,"<strong>$1</strong>");
  t=t.replace(/(^|[^\w_])__(?=\S)([\s\S]*?\S)__(?![\w_])/g,"$1<strong>$2</strong>");
  t=t.replace(/~~(?=\S)([\s\S]*?\S)~~/g,"<del>$1</del>");
  t=t.replace(/(^|[^*\w])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?!\*)/g,"$1<em>$2</em>");
  t=t.replace(/(^|[^\w_])_(?=[^\s_])([^_\n]*?[^\s_])_(?![\w_])/g,"$1<em>$2</em>");
  return t.replace(/\u0000(\d+)\u0001/g,(m,i)=>stash[+i]);
}
function rdRenderMarkdown(src){
  const lines=String(src||"").replace(/\r\n?/g,"\n").split("\n");
  const out=[];let i=0;
  const isBlank=l=>!/\S/.test(l);
  const isFence=l=>/^\s{0,3}(```|~~~)/.test(l);
  const isHr=l=>/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(l);
  const isHead=l=>/^\s{0,3}#{1,6}\s+\S/.test(l);
  const isQuote=l=>/^\s{0,3}>/.test(l);
  const isUl=l=>/^\s{0,3}[-*+]\s+\S/.test(l);
  const isOl=l=>/^\s{0,3}\d{1,9}[.)]\s+\S/.test(l);
  const startsBlock=l=>isFence(l)||isHr(l)||isHead(l)||isQuote(l)||isUl(l)||isOl(l);
  while(i<lines.length){
    const line=lines[i];
    if(isBlank(line)){i++;continue;}
    if(isFence(line)){
      const mark=line.trim().slice(0,3),buf=[];i++;
      while(i<lines.length&&!lines[i].trim().startsWith(mark)){buf.push(lines[i]);i++;}
      i++; // 跳过结束围栏（缺失时读到文末）
      out.push('<pre class="rd-md-pre"><code>'+escapeHTML(buf.join("\n"))+'</code></pre>');
      continue;
    }
    if(isHr(line)){out.push("<hr>");i++;continue;}
    const h=/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if(h&&isHead(line)){
      const lv=Math.min(6,h[1].length+2); // # → h3，避免和页面标题层级冲突
      out.push("<h"+lv+' class="rd-md-h">'+rdMdInline(h[2])+"</h"+lv+">");i++;continue;
    }
    if(isQuote(line)){
      const buf=[];
      while(i<lines.length&&isQuote(lines[i])){buf.push(lines[i].replace(/^\s{0,3}>\s?/,""));i++;}
      out.push("<blockquote>"+rdRenderMarkdown(buf.join("\n"))+"</blockquote>");continue;
    }
    if(isUl(line)||isOl(line)){
      const ordered=isOl(line),tag=ordered?"ol":"ul",items=[];
      const same=l=>ordered?isOl(l):isUl(l);
      const nextNonBlank=j=>{while(j<lines.length&&isBlank(lines[j]))j++;return j;};
      while(i<lines.length){
        if(isBlank(lines[i])){ // 空行后若仍是同类列表项，则视为同一个列表
          const j=nextNonBlank(i);
          if(j<lines.length&&same(lines[j])&&!/^\s{2,}/.test(lines[j])){i=j;continue;}
          break;
        }
        if(!(same(lines[i])||(/^\s{2,}\S/.test(lines[i])&&items.length)))break;
        if(same(lines[i])&&!/^\s{2,}/.test(lines[i])){
          items.push(lines[i].replace(ordered?/^\s{0,3}\d{1,9}[.)]\s+/:/^\s{0,3}[-*+]\s+/,""));
        }else items[items.length-1]+="\n"+lines[i].trim(); // 缩进行并入上一项（含嵌套写法，按一层展示）
        i++;
      }
      const start=ordered?parseInt(/^\s*(\d+)/.exec(line)?.[1]||"1",10):0;
      out.push("<"+tag+(ordered&&start>1?' start="'+start+'"':"")+">"+items.map(it=>{
        const task=/^\[([ xX])\]\s+([\s\S]*)$/.exec(it);
        if(task&&!ordered)return '<li class="rd-md-task">'+(task[1]===" "?"☐ ":"☑ ")+rdMdInline(task[2]).replace(/\n/g,"<br>")+"</li>";
        return "<li>"+rdMdInline(it).replace(/\n/g,"<br>")+"</li>";
      }).join("")+"</"+tag+">");
      continue;
    }
    // 普通段落：连续非空行，遇到块级语法即停；行末两空格或单换行都按换行显示
    const buf=[];
    while(i<lines.length&&!isBlank(lines[i])&&(!buf.length||!startsBlock(lines[i]))){buf.push(lines[i]);i++;}
    out.push("<p>"+buf.map(l=>rdMdInline(l.replace(/\s+$/,""))).join("<br>")+"</p>");
  }
  return out.join("");
}
// 列表摘要用：去掉 Markdown 标记，只留可读文字
function rdMdPlain(src){
  return String(src||"").replace(/\r\n?/g,"\n")
    .replace(/^\s{0,3}(```|~~~).*$/gm,"")
    .replace(/^\s{0,3}#{1,6}\s+/gm,"").replace(/^\s{0,3}>\s?/gm,"")
    .replace(/^\s{0,3}([-*+]|\d{1,9}[.)])\s+(\[[ xX]\]\s+)?/gm,"")
    .replace(/^\s{0,3}([-*_])(\s*\1){2,}\s*$/gm,"")
    .replace(/\[([^\]\n]+)\]\([^)\s]+[^)]*\)/g,"$1")
    .replace(/(\*\*|__|~~|`)/g,"").replace(/(^|[^\w*])\*(?=\S)([^*\n]+?)\*/g,"$1$2")
    .replace(/\s*\n+\s*/g," ").trim();
}
const rdMdBlock=(text,cls="")=>'<div class="rd-md '+cls+'">'+rdRenderMarkdown(text)+"</div>";
const count=(p)=>D.db.notes[RDCore.ref(p)]||null;
const annotated=p=>{
  const k=RDCore.ref(p);
  if(Object.entries(D.db.sectionNotes||{}).some(([id,n])=>id.endsWith("|"+k)
    && (n.text||Object.values(n.values||{}).some(Boolean))))return true;
  const n=D.db.notes[k];
  return !!n && (
    !!String(n.status||n.priority||n.tags||n.freeText||"").trim() ||
    ["categoryIds","chapterIds","projectIds"].some(k=>(n[k]||[]).length) ||
    (n.excerpts||[]).length || ["analysis","custom"].some(k=>Object.values(n[k]||{}).some(v=>String(v||"").trim()))
  );
};
const noteOf=p=>RDCore.normalizeNote(D.db.notes[RDCore.ref(p)]);
// v0.9.9.2: 删除撤销与瞬时提示分离，不依赖 XUL 浮层的鼠标命中或倒计时。
const rdUndo={pending:null,busy:false,feedback:""};
let rdToastTimer=0;
function rdUndoMarkup(){
 return `<div class="rd-undo-strip" data-rd-undo-strip="drawer" hidden>
  <span class="rd-undo-message" aria-live="polite"></span>
  <button type="button" class="button small rd-undo-button" data-action="undo-delete">撤销删除</button>
  <button type="button" class="button quiet small rd-undo-dismiss" data-action="dismiss-delete-undo" aria-label="关闭撤销提示" title="关闭撤销提示">×</button>
 </div>`;
}
function rdUndoSync(){
 for(const host of all("[data-rd-undo-strip]")){
  const a=rdUndo.pending;
  host.hidden=!a;
  host.querySelector(".rd-undo-message").textContent=a?a.message+(rdUndo.feedback?" · "+rdUndo.feedback:""):"";
  const b=host.querySelector("[data-action='undo-delete']");
  b.disabled=rdUndo.busy;
  b.textContent=rdUndo.busy?"正在恢复…":"撤销删除";
  host.querySelector("[data-action='dismiss-delete-undo']").disabled=rdUndo.busy;
 }
}
function rdUndoDismiss(){
 if(rdUndo.busy)return;
 rdUndo.pending=null;rdUndo.feedback="";rdUndoSync();
}
async function rdUndoRun(){
 const act=rdUndo.pending;
 if(rdUndo.busy)return;
 if(!act){toast("没有可撤销的删除");return;}
 if($("#rd-confirm-root")||$("#paper-form")||$("#section-note-form")||$("#rd-matrix-cell-editor")||matrixSummaryDirty()){
  rdUndo.feedback="请先保存或退出当前编辑，再撤销删除";rdUndoSync();return;
 }
 rdUndo.busy=true;rdUndo.feedback="正在恢复";rdUndoSync();
 try{
  try{RDCore.getZotero().debug("[researchdesk] undo-delete: "+act.message);}catch(_){}
  const ok=await act.run();
  if(rdUndo.pending===act){
   if(ok===false){
    if(!rdUndo.feedback||rdUndo.feedback==="正在恢复")rdUndo.feedback="撤销未完成，请检查回收站或当前记录";
   }else{rdUndo.pending=null;rdUndo.feedback="";}
  }
 }catch(err){
  rdDebug("undo-delete",err);
  if(rdUndo.pending===act)rdUndo.feedback="撤销失败："+String(err?.message||err);
  toast("撤销失败："+String(err?.message||err));
 }finally{rdUndo.busy=false;rdUndoSync();}
}
function toast(t,opts){
 const text=String(t==null?"":t);opts=opts||{};
 const el=$("#toast");
 if(opts.action&&typeof opts.action.run==="function"){
  // 保留最后一次删除的操作对象；普通通知和计时器都不能清除它。
  rdUndo.pending={...opts.action,message:text};rdUndo.feedback="";
  if(el){clearTimeout(rdToastTimer);el.classList.remove("show");}
  rdUndoSync();return;
 }
 const kind=opts.kind||(/失败|错误|出错|无法/.test(text)?"error":/请先|不能|已存在|尚未|没有|找不到/.test(text)?"warn":"");
 if(rdUndo.busy&&rdUndo.pending&&kind){rdUndo.feedback=text;rdUndoSync();}
 if(!el)return;
 el.textContent=text;el.classList.remove("error","warn","has-action");
 if(kind)el.classList.add(kind);
 el.setAttribute("role",kind==="error"?"alert":"status");
 clearTimeout(rdToastTimer);el.classList.add("show");
 rdToastTimer=setTimeout(()=>el.classList.remove("show"),opts.ms||(kind==="error"?6000:3300));
}
// 应用内确认框，替代系统 confirm()。返回 Promise<boolean>；Esc/点空白=取消，Enter=确定（危险操作默认聚焦"取消"）。
// 按钮文字按内容推断：含"放弃"→「放弃 / 继续编辑」；含"彻底删除/覆盖/移除这一栏"→ 红色危险按钮。
let rdConfirmCurrent=null;
function rdConfirm(message,opts){
  opts=opts||{};const msg=String(message);
  const discard=/放弃/.test(msg),danger=opts.danger??(discard||/彻底删除|覆盖|移除这一栏/.test(msg));
  const okText=opts.okText||(discard?"放弃":/归档/.test(msg)?"归档":/移入回收站/.test(msg)?"移入回收站":/恢复/.test(msg)?"恢复":/彻底删除/.test(msg)?"彻底删除":/覆盖/.test(msg)?"覆盖":"确定");
  const cancelText=opts.cancelText||(discard?"继续编辑":"取消");
  return new Promise(resolve=>{
    if(rdConfirmCurrent)rdConfirmCurrent(false);
    const host=document.createElementNS(HTML_NS,"div");host.id="rd-confirm-root";
    mountHTML(host,`<div class="rd-confirm-backdrop"><div class="rd-confirm" role="alertdialog" aria-modal="true" aria-describedby="rd-confirm-text">
      <div class="rd-confirm-text" id="rd-confirm-text">${v(msg)}</div>
      <div class="rd-confirm-actions"><button type="button" class="button secondary" data-rd-confirm="no">${v(cancelText)}</button>
      <button type="button" class="button ${danger?"danger":"primary"}" data-rd-confirm="yes">${v(okText)}</button></div></div></div>`);
    const prev=document.activeElement;
    const yes=host.querySelector('[data-rd-confirm="yes"]'),no=host.querySelector('[data-rd-confirm="no"]');
    const done=val=>{
      if(!rdConfirmCurrent)return;rdConfirmCurrent=null;
      window.removeEventListener("keydown",onKey,true);host.remove();
      try{prev&&prev.focus&&prev.focus();}catch(_){}
      resolve(val);
    };
    const onKey=ev=>{
      if(ev.key==="Escape"){ev.preventDefault();ev.stopPropagation();ev.stopImmediatePropagation();done(false);}
      else if(ev.key==="Enter"){ev.preventDefault();ev.stopPropagation();ev.stopImmediatePropagation();done(document.activeElement===no?false:true);}
      else if(ev.key==="Tab"){ev.preventDefault();ev.stopPropagation();ev.stopImmediatePropagation();(document.activeElement===yes?no:yes).focus();}
      else{ev.stopPropagation();}
    };
    host.addEventListener("click",ev=>{
      ev.stopPropagation();
      const b=ev.target.closest&&ev.target.closest("[data-rd-confirm]");
      if(b)done(b.dataset.rdConfirm==="yes");
      else if(ev.target.classList&&ev.target.classList.contains("rd-confirm-backdrop"))done(false);
    });
    rdConfirmCurrent=done;
    window.addEventListener("keydown",onKey,true);
    ($("#modal-root")?.parentNode||document.documentElement).appendChild(host);
    (danger?no:yes).focus();
  });
}
function saveState(text){$("#save-status").textContent=text}
async function persist(options={},data=D.db){
 const byRef=new Map(D.items.map(p=>[RDCore.ref(p),p]));
 for(const [key,n] of Object.entries(data.notes)){
   const p=byRef.get(key);if(p&&n&&!n.metadata)n.metadata={title:p.title||"",authors:p.authors||"",year:p.year||"",journal:p.journal||"",doi:p.doi||""};
 }
 // v0.9.6.4: 矩阵撤销/重做栈随主数据一起落盘（仅在栈变化后才重新打包，避免每次按键都序列化）。
 if(rdMatrixHistoryDirty){rdPackMatrixHistory();rdMatrixHistoryDirty=false;if(data!==D.db)data.matrixHistory=D.db.matrixHistory;}
 saveState("正在保存…");rdPendingWrites++;
 try{await RDCore.save(data,options);rdSaveFailed=false;saveState("✓ 研究数据已保存到本地");}
 catch(e){rdSaveFailed=true;saveState("保存出错");toast("保存失败："+e.message);throw e;}
 finally{rdPendingWrites--;}}
function titles(){return {analysis:"文献分析",home:"研究概览",library:"Zotero 文件夹",workspace:"论文项目与章节",notes:"我的笔记",
  organize:"旧版分类",chapters:"旧版章节",ideas:"研究线索",fields:"模板与条目",matrices:"文献矩阵",data:"导出研究资料",settings:"设置"}}

function navigate(view,preserveMatrix=false){
 if(view!==D.view&&view==="matrices"&&!preserveMatrix){resetMatrixUI();D.matrixQuery=selectedMatrix()?.query||"";}
 if(view!=="analysis"&&rd16Session){rd16Session=null;D.current=null;D.currentSectionNote=null;}
 D.view=view;render();$("#rd-content").scrollTop=0;
}

function render(){
 rd092BeforeRender();
 const activeView=D.view==="analysis"?rd16Session?.origin?.view:D.view;
 all("[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===activeView));
 $("#current-title").textContent=titles()[D.view]||"文献分析";
 const host=$("#rd-content");
 host.classList.toggle("rd16-analysis-view",D.view==="analysis");
 if(D.view==="analysis"){
   if(!rd16Session){D.view="library";return render();}
   if($("#paper-form")?.dataset.key!==rd16Session.key||host.dataset.rd092View!=="analysis")rd16MountAnalysis();
   rd092AfterRender();rd16UpdateSections();return;
 }
 const scenes={home,library,workspace,notes,organize,chapters,ideas,fields,matrices,data,settings};
 const markup=scenes[D.view]();
 if(host.dataset?.rd092View===D.view&&host.firstChild)patchHTML(host,markup);else mountHTML(host,markup);
 rd092AfterRender();
}

/* 顶栏（#current-title）已经显示当前视图名，内容区不再重复页面标题。
   这里只保留副标题说明与右侧操作按钮；两者都为空时整条标题栏不渲染。 */
function header(eyebrow,title,subtitle,buttons=""){
 const sub=!subtitle||["library","workspace","notes","matrices"].includes(D.view)?"":`<p>${v(subtitle)}</p>`;
 if(!sub&&!buttons)return "";
 return `<div class="section-heading"><div>${sub}</div><div class="actions">${buttons}</div></div>`;
}
function btn(text,action,attrs="",cls="secondary"){return `<button class="button ${cls}" type="button" data-action="${action}" ${attrs}>${text}</button>`;}
function stat(label,n,caption,icon,view=""){
 const inner=`<div class="stat-head"><span>${v(label)}</span><span class="stat-symbol">${icon}</span></div>
  <div class="stat-number">${n}</div><div class="stat-foot">${v(caption)}${view?'<span class="stat-go">跳转 →</span>':''}</div>`;
 return view?`<button type="button" class="stat stat-link" data-view="${v(view)}" title="点击查看${v(label)}">${inner}</button>`
   :`<article class="stat">${inner}</article>`;
}
function paperRow(p){
  let n=noteOf(p),status=n.status||"未设置";
  const code=RDCore.ref(p);
  return `<button class="paper-row" data-action="edit-paper" data-key="${v(code)}">
   <span class="paper-symbol">${rdIcon("document")}</span><span class="paper-row-main"><span class="paper-title">${v(p.title||"(Zotero 未填写题名)")}</span>
   <span class="paper-sub">${v(short(p.authors,45)||"作者未填写")} · ${v(p.year||"年份未知")} · ${v(short(p.journal,30)||p.libraryName)}</span></span>
   ${n.status?`<span class="pill ${n.status==="已精读"?"mint":"blue"}">${v(status)}</span>`:""}<span style="color:#a4afc0">›</span></button>`;
}
// ── v0.9.4: 研究概览图表 ────────────────────────────────────────────────────

function rdDonutSVG(slices,size=176,unit=""){
 const total=slices.reduce((s,x)=>s+x.n,0),r=43,len=2*Math.PI*r;
 const cx=60,cy=60;let offset=0;
 const arcs=total?slices.filter(s=>s.n>0).map(s=>{
   const l=len*s.n/total,tip=v(s.label+"："+s.n+"（"+(100*s.n/total).toFixed(1)+"%）");
   const segment=l>=len-1e-8
     ?`<circle cx="60" cy="60" r="${r}" fill="none" stroke="${s.c}" stroke-width="18"><title>${tip}</title></circle>`
     :`<circle cx="60" cy="60" r="${r}" fill="none" stroke="${s.c}" stroke-width="18" stroke-dasharray="${l} ${len-l}" stroke-dashoffset="${-offset}" transform="rotate(-90 60 60)"><title>${tip}</title></circle>`;
   offset+=l;return segment;
 }).join(""):"";
 return `<svg class="rd10-donut" width="${size}" height="${size}" viewBox="0 0 120 120" role="img" aria-label="${v(unit+" "+total)}">
 <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--g229)" stroke-width="18"/>${arcs}
 <text x="60" y="56" text-anchor="middle" class="rd10-donut-number">${total}</text>
 <text x="60" y="73" text-anchor="middle" class="rd10-donut-unit">${v(unit)}</text></svg>`;
}
const rd10Colors=["#2da58f","#df9e58","#c87082","#e5e5e5"];
const rd10Metrics=[["reading","阅读状态"],["notes","笔记完成度"],["project","项目进度"],["ideas","研究线索阶段"]];
let rd10Metric="reading",rd10ProjectScope="";
const rd10Has=x=>x!=null&&String(x).trim()!=="";
function rd10HasValues(obj){return Object.values(obj||{}).some(rd10Has);}
function rd10SectionNoteHas(n){return !!n&&(rd10Has(n.text)||rd10HasValues(n.values));}
function rd10DashboardStats(metric=rd10Metric,projectScope=rd10ProjectScope){
 let labels=[],counts=[],unit="",desc="";
 if(metric==="notes"){
   labels=["有结构化分析","仅自由笔记","仅原文摘录","尚无笔记正文"];
   counts=[0,0,0,0];unit="篇文献";
   const sectionsByRef=new Map();
   for(const [id,n] of Object.entries(D.db.sectionNotes||{})){
     const sep=id.indexOf("|");if(sep<0)continue;
     const ref=id.slice(sep+1),info=sectionsByRef.get(ref)||{analysis:false,text:false};
     info.analysis=info.analysis||rd10HasValues(n.values);info.text=info.text||rd10Has(n.text);
     sectionsByRef.set(ref,info);
   }
   for(const p of D.items){
     const key=RDCore.ref(p),n=RDCore.normalizeNote(D.db.notes[key]),sec=sectionsByRef.get(key);
     const i=rd10HasValues(n.analysis)||rd10HasValues(n.custom)||sec?.analysis?0:
       rd10Has(n.freeText)||sec?.text?1:
       (n.excerpts||[]).some(e=>rd10Has(e.text)||rd10Has(e.comment))?2:3;
     counts[i]++;
   }
   desc="按当前 Zotero 全部文献统计，依次按结构化分析、自由笔记、摘录归类，每篇只计一次；包含章节笔记。仅阅读状态或标签不计作正文。";
 }else if(metric==="project"){
   labels=["关联文献全部有小节笔记","部分文献有小节笔记","已关联但未写笔记","未关联文献"];
   counts=[0,0,0,0];unit="个章节";
   const projects=(D.db.projects||[]).filter(p=>!p.archived&&(!projectScope||p.id===projectScope));
   const ids=new Set(projects.map(p=>p.id));
   for(const s of D.db.sections||[]){
     if(s.archived||!ids.has(s.projectId))continue;
     const refs=[...new Set(D.db.sectionPapers[s.id]||[])];
     const filled=refs.filter(key=>rd10SectionNoteHas(D.db.sectionNotes[s.id+"|"+key])).length;
     counts[!refs.length?3:filled===refs.length?0:filled>0?1:2]++;
   }
   desc="按未归档项目中的有效章节统计小节笔记覆盖率；这是笔记覆盖情况，不代表论文写作已完成。";
 }else if(metric==="ideas"){
   labels=["重点跟进","等待验证","灵感收集"];counts=[0,0,0];unit="条线索";
   for(const idea of D.db.ideas||[])counts[idea.stage==="重点跟进"?0:idea.stage==="待验证"?1:2]++;
   desc="按已有研究线索的阶段统计；每条线索只计一次。";
 }else{
   labels=["已精读","阅读中","待读","未记录"];counts=[0,0,0,0];unit="篇文献";
   for(const p of D.items){const i=labels.slice(0,3).indexOf(noteOf(p).status);counts[i<0?3:i]++;}
   desc="以当前 Zotero 全部文献为分母，按原有阅读状态统计；未设置阅读状态的文献归入未记录。";
 }
 return {unit,desc,slices:labels.map((label,i)=>({label,n:counts[i],c:metric==="ideas"&&i===2?rd10Colors[3]:rd10Colors[i]}))};
}

function rd11YearChart(){
 const counts=new Map();let unknown=0;
 for(const p of D.items){
   const y=String(p.year||"").trim();
   if(/^\d{4}$/.test(y))counts.set(y,(counts.get(y)||0)+1);else unknown++;
 }
 const years=[...counts.keys()].sort(),shown=years.slice(-12);
 const max=Math.max(1,...shown.map(y=>counts.get(y)));
 return `<section class="rd11-years" aria-label="文献年份分布">
 <div class="rd11-chart-heading"><h3>文献年份分布</h3><span class="tiny">${shown.length?shown[0]+"–"+shown[shown.length-1]:""}</span></div>
 ${shown.length?`<div class="rd094-bars">${shown.map(y=>`<div class="rd094-bar-row"><span class="rd094-bar-label">${v(y)}</span><div class="rd094-bar-track"><div class="rd094-bar-fill" style="width:${(100*counts.get(y)/max).toFixed(2)}%"></div></div><span class="rd094-bar-val">${counts.get(y)}</span></div>`).join("")}</div>`:'<p class="tiny">暂无有效年份信息。</p>'}
 ${unknown||years.length>12?`<p class="tiny rd11-year-note">${unknown?"年份未记录："+unknown+" 篇。":""}${years.length>12?"显示最近 12 个有文献的年份。":""}</p>`:""}</section>`;
}
function rd13CountChart(slices,unit){
 const peak=Math.max(0,...slices.map(s=>s.n));
 // Four integer intervals with readable ticks; empty/zero data never divides by 0.
 const stepRaw=Math.max(1,peak/4),power=Math.pow(10,Math.floor(Math.log10(stepRaw)));
 const step=([1,2,5,10].find(n=>n*power>=stepRaw)||10)*power;
 const max=4*step;
 const shortLabels={
   reading:["已精读","阅读中","待读","未记录"],
   notes:["结构化分析","自由笔记","原文摘录","尚无正文"],
   project:["全部覆盖","部分覆盖","尚无笔记","未关联文献"],
   ideas:["重点跟进","等待验证","灵感收集"]
 }[rd10Metric]||[];
 const ticks=Array.from({length:5},(_,i)=>{
   const n=i*step;
   return `<div class="rd13-tick" style="bottom:${i*25}%"><span>${n}</span><i></i></div>`;
 }).join("");
 const bars=slices.map((s,i)=>{
   const h=s.n/max*100;
   const label=shortLabels[i]||s.label;
   return `<div class="rd13-bar-col" style="--rd13-height:${h}%;--rd13-bar-color:${s.c}" data-count="${s.n}" title="${v(s.label)}：${s.n} ${v(unit)}">
    <div class="rd13-bar-track"><div class="rd13-bar-fill"></div><span class="rd13-bar-number">${s.n}</span></div>
    <span class="rd13-bar-label">${v(label)}</span></div>`;
 }).join("");
 return `<section class="rd13-count-panel" aria-label="具体数量：${v(unit)}">
 <div class="rd13-chart-title"><h3>数量分布</h3><span class="tiny">${v(unit)}</span></div>
 <div class="rd13-count-chart">
 <div class="rd13-gridlines" aria-hidden="true">${ticks}</div>
 <div class="rd13-bar-cols" style="--rd13-cols:${slices.length}">${bars}</div>
 </div></section>`;
}
function rd10DashboardCard(){
 const projects=(D.db.projects||[]).filter(p=>!p.archived);
 if(rd10ProjectScope&&!projects.some(p=>p.id===rd10ProjectScope))rd10ProjectScope="";
 const {unit,desc,slices}=rd10DashboardStats();
 const total=slices.reduce((sum,s)=>sum+s.n,0);
 const tabs=rd10Metrics.map(([k,l])=>`<button type="button" class="button small rd11-metric ${k===rd10Metric?"primary":""}" data-action="home-metric" data-id="${k}" aria-pressed="${k===rd10Metric}">${v(l)}</button>`).join("");
 const legend=slices.map(s=>`<div class="rd13-legend-item" title="${v(s.label)}">
 <span class="rd094-dot" style="background:${s.c}"></span>
 <span class="rd13-legend-label">${v(s.label)}</span>
 <strong class="rd13-legend-count">${s.n}</strong><span class="rd10-percent">${total?(100*s.n/total).toFixed(1)+"%":"—"}</span></div>`).join("");
 return `<section class="rd094-chart-card rd10-dashboard rd13-dashboard" id="rd10-dashboard">
 <div class="rd11-chart-heading"><h2>研究数据总览</h2></div>
 <div class="rd13-controls"><div class="rd11-metric-row" role="group" aria-label="统计维度">${tabs}</div>
 ${rd10Metric==="project"?`<div class="rd11-project-scope"><label for="rd10-home-project">项目范围</label><select id="rd10-home-project" class="select" aria-label="统计项目范围"><option value="">全部项目</option>${projects.map(p=>`<option value="${v(p.id)}" ${p.id===rd10ProjectScope?"selected":""}>${v(p.name)}</option>`).join("")}</select></div>`:""}</div>
 <div class="rd13-dashboard-grid">
 <section class="rd13-ring-panel" aria-label="比例分布">
 <div class="rd13-chart-title"><h3>比例分布</h3><span class="tiny">占比</span></div>
 <div class="rd13-ring-wrap">${rdDonutSVG(slices,190,unit)}</div>
 </section>
 ${rd13CountChart(slices,unit)}
 </div>
 <div class="rd13-legend" style="--rd13-cols:${slices.length}" aria-label="共享图例：类别、数量、比例">${legend}</div>
 <p class="tiny rd10-dashboard-caption">${total?v(desc):"当前统计范围没有数据。"+v(desc)}</p></section>`;
}

function rd11RefreshDashboard(){
 const chart=$("#rd10-dashboard");if(!chart)return;
 const parsed=new DOMParser().parseFromString(rd10DashboardCard(),"text/html");
 rdPatchNode(chart,parsed.body.firstElementChild);
}


function rdHomeChartsExtra(){
 const projects=(D.db.projects||[]).filter(p=>!p.archived);
 const yearFold=rd10Fold("文献年份分布",rd11YearChart(),false,"rd13-year-stats");
 if(!projects.length)return yearFold;
 const sections=(D.db.sections||[]).filter(s=>!s.archived);
 const withNotes=new Set(Object.entries(D.db.sectionNotes||{}).filter(([k,n])=>rd10SectionNoteHas(n)).map(([k])=>k.slice(0,k.indexOf("|"))));
 const rows=projects.map(p=>{
   const secs=sections.filter(s=>s.projectId===p.id),n=secs.filter(s=>withNotes.has(s.id)).length;
   const pct=secs.length?Math.round(100*n/secs.length):0;
   return `<div class="rd094-proj-row"><span class="rd094-proj-name" title="${v(p.name)}">${v(p.name)}</span><div class="rd094-prog-track"><div class="rd094-prog-fill" style="width:${pct}%"></div></div><span class="rd094-proj-pct">${n}/${secs.length} · ${pct}%</span></div>`;
 }).join("");
 return yearFold+rd10Fold("各项目章节笔记覆盖率",`<div class="rd094-progs rd11-project-progress">${rows}</div>`,false,"rd10-extra-stats");
}

function home(){
  let total=D.items.length,studied=D.items.filter(annotated).length,
    done=D.items.filter(p=>noteOf(p).status==="已精读").length,
    currently=D.items.filter(p=>noteOf(p).status==="阅读中").length;
  let recent=[...D.items].filter(annotated).sort((a,b)=>
    (D.db.notes[RDCore.ref(b)]?.updated||"").localeCompare(D.db.notes[RDCore.ref(a)]?.updated||"")).slice(0,5);
  let queued=D.items.filter(p=>["待读","阅读中"].includes(noteOf(p).status))
    .sort((a,b)=>(noteOf(b).priority==="必读")-(noteOf(a).priority==="必读")).slice(0,5);
  return `<section class="stats">${stat("Zotero 文献",total,"同步读取条目元数据","▤","library")}
    ${stat("已写分析",studied,"至少有一条插件阅读记录","✎","notes")}
    ${stat("已精读",done,"阅读状态由你决定","✓","notes")}
    ${stat("研究线索",D.db.ideas.length,"记录任何尚不成熟的想法","✧","ideas")}</section>
   ${rd10DashboardCard()}
   <div class="cols-two">
    <section class="panel"><h2>继续阅读</h2><div class="subtitle">从你的 Zotero 文献清单中挑一篇</div>
      <div class="recent-list">${queued.length?queued.map(paperRow).join(""):emptySmall("还没有设置待读或正在阅读的文献","打开文献卡片后，可以自行设置状态。")}</div></section>
    <section class="panel"><h2>最近编辑</h2><div class="subtitle">所有笔记均可留空，随时补充</div>
      <div class="recent-list">${recent.length?recent.map(paperRow).join(""):emptySmall("还没有精读笔记","从 Zotero 文献库选择一篇论文，即可开始。")}</div></section>
   </div>
   <div class="panel" style="display:flex;justify-content:space-between;gap:14px;align-items:center;flex-wrap:wrap">
    <div><h2>从自己的研究结构开始</h2><div class="subtitle">当前有 ${D.db.projects.length} 个论文项目 · ${(D.db.sections||[]).length} 个章节/小节 · ${Object.keys(D.db.sectionNotes||{}).length} 份章节笔记</div></div>
    <div style="display:flex;gap:7px">${btn("建立论文项目","go-workspace")}${btn("查看我的笔记","go-notes")}</div></div>
   ${rdHomeChartsExtra()}
   <details class="panel rd092-guide" style="margin-bottom:12px"><summary>使用指南</summary>
     <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
       <div><h2>第一次使用？从这里开始</h2>
       <div class="subtitle">只需要三步，你就可以把 Zotero 文献整理成属于自己的研究资料。任何内容都可以先留空。</div></div>
       <span class="pill blue">快速上手</span>
     </div>
     <div class="guide-steps">
       <div class="guide-step"><span class="guide-num">01</span><strong>从 Zotero 选择论文</strong>
         <p>不用再手动输入题名或 DOI。进入文献库搜索论文，打开阅读卡片就能做笔记。</p>
         ${btn("打开文献库","go-library",'',"small")}
       </div>
       <div class="guide-step"><span class="guide-num">02</span><strong>按自己的习惯做笔记</strong>
         <p>一句话、一个结论都可以保存。分析字段和阅读状态全部允许空着。</p>
         ${btn("查看阅读文献","go-library",'',"small")}
       </div>
       <div class="guide-step"><span class="guide-num">03</span><strong>创建自己的论文章节</strong>
         <p>先建立研究项目，再添加综述章节和小节。每个小节可以配置不同的分析字段。</p>
         ${btn("＋ 新建论文项目","go-workspace",'',"small")}
       </div>
     </div>
   </details>
   ${D.errors.length?`<div class="notice" style="margin-top:12px">部分 Zotero 文献库读取失败：${v(D.errors.join("；"))}</div>`:""}`;
}
function emptySmall(title,desc){
 return `<div class="empty" style="padding:26px 10px"><div class="empty-symbol">✧</div><h3>${v(title)}</h3><p>${v(desc)}</p></div>`;
}
function choices(allItems,selected,label="全部"){
 return `<option value="">${v(label)}</option>`+allItems.map(x=>`<option value="${v(x.id)}" ${x.id===selected?"selected":""}>${v(x.name||"(未命名)")}</option>`).join("");
}
function libFiltered(){
 const q=D.search.trim().toLocaleLowerCase();
 // 索引预查（结果缓存在局部变量供 filter 内部使用）
 const _libIdxResult=q?RDCore.searchIndex(q):null;
 const allowed=D.collectionID==null?null:(D.includeChildren?
   RDCore.descendantsOf(D.collections,D.collectionID):new Set([String(D.collectionID)]));
 return D.items.filter(p=>{
  let n=noteOf(p);
  if(allowed && !(p.collectionKeys||[]).some(k=>allowed.has(k)))return false;
  if(D.category && !n.categoryIds.includes(D.category))return false;
  if(D.chapter && !n.chapterIds.includes(D.chapter))return false;
  if(D.project && !n.projectIds.includes(D.project))return false;
  if(D.status && n.status!==D.status)return false;
  if(D.library && String(p.libraryID)!==D.library)return false;
  if(q){
    // 走索引（若已建立），回退到全文扫描
    const pRef=RDCore.ref(p);
    const idxHit=_libIdxResult?_libIdxResult.has(pRef):RDCore.noteSearchText(D.db,pRef,p).includes(q);
    if(!idxHit&&!RDCore.names(n.categoryIds,D.db.categories).toLocaleLowerCase().includes(q))return false;
  }
  return true;
 });
}
function rd21Search(id,placeholder,value){
 return `<div class="search rd21-search"><svg class="rd21-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></svg><input class="input" id="${v(id)}" aria-label="${v(placeholder)}" placeholder="${v(placeholder)}" value="${v(value||"")}"/></div>`;
}

function libraryList(){
 const items=libFiltered(),pages=Math.max(1,Math.ceil(items.length/D.pageSize));
 D.pageNo=Math.max(1,Math.min(D.pageNo,pages));
 const offset=(D.pageNo-1)*D.pageSize,slice=items.slice(offset,offset+D.pageSize);
 if(!items.length)return emptySmall(D.items.length?"没有找到匹配的文献":"Zotero 文献库尚无可显示条目",D.items.length?"试试清除筛选条件。":"请先在 Zotero 中收藏一篇论文，再点击刷新。");
 const rows=slice.map(p=>{
   const n=noteOf(p),key=RDCore.ref(p),categories=RDCore.names(n.categoryIds,D.db.categories),title=p.title||"(Zotero 未填写题名)";
   return `<tr class="rd21-library-row">
     <td class="rd21-title-cell"><button type="button" class="rd21-open-paper" data-action="edit-paper" data-key="${v(key)}" title="${v("打开文献分析："+title)}">${rdIcon("document")}<span>${v(title)}</span></button>${categories?`<div class="rd21-library-category" title="${v(categories)}">${v(categories)}</div>`:""}</td>
     <td class="rd21-authors-cell" title="${v(p.authors||"")}">${v(p.authors||"—")}</td>
     <td class="rd21-year-cell">${v(p.year||"—")}</td>
     <td class="rd21-journal-cell" title="${v(p.journal||p.libraryName||"")}">${v(p.journal||p.libraryName||"—")}</td>
     <td class="rd21-status-cell"><span class="rd21-status ${n.status==="已精读"?"rd21-status-done":n.status==="阅读中"?"rd21-status-reading":""}">${v(n.status||"—")}</span></td>
   </tr>`;
 }).join("");
 return `<div class="rd21-library-scroll" tabindex="0" aria-label="Zotero 文献列表">
 <table class="rd21-library-table"><colgroup><col class="rd21-col-title"/><col class="rd21-col-authors"/><col class="rd21-col-year"/><col class="rd21-col-journal"/><col class="rd21-col-status"/></colgroup><thead><tr><th scope="col">题名</th><th scope="col">作者</th><th scope="col">年份</th><th scope="col">期刊 / 来源</th><th scope="col">阅读状态</th></tr></thead><tbody>${rows}</tbody></table></div>
 <div class="pager rd21-library-pager"><span class="tiny">第 ${offset+1}—${Math.min(offset+D.pageSize,items.length)} 篇 / 共 ${items.length} 篇</span>
 <div class="pager-actions"><button class="button quiet small" type="button" data-action="prev-page" title="上一页" aria-label="上一页" ${D.pageNo<=1?"disabled":""}>‹</button><span class="pager-count">${D.pageNo} / ${pages}</span><button class="button quiet small" type="button" data-action="next-page" title="下一页" aria-label="下一页" ${D.pageNo>=pages?"disabled":""}>›</button></div></div>`;
}

function collectionTree(){
 // A true Zotero-style collapsible hierarchy: only expanded branches render.
 // We use explicit layout attributes as a fallback for Zotero XUL HTML windows.
 const children=new Map();
 for(const c of D.collections){
   const key=c.parentKey||"";
   if(!children.has(key))children.set(key,[]);
   children.get(key).push(c);
 }
 for(const bucket of children.values())bucket.sort((a,b)=>a.name.localeCompare(b.name,"zh-CN"));
 const seen=new Set();
 function nested(c,depth){
   if(seen.has(c.key))return "";
   seen.add(c.key);
   const subs=children.get(c.key)||[];
   const expanded=D.openFolders.has(c.key),selected=D.collectionID===c.key;
   const exact=D.items.filter(p=>(p.collectionKeys||[]).includes(c.key)).length;
   const indent=Math.min(depth*12,72);
   return `<div class="rd-folder-branch" role="treeitem" aria-expanded="${subs.length?expanded:'false'}">
     <div class="rd-folder-line ${selected?"selected":""}" style="display:flex;align-items:center;min-width:0;padding-left:${8+indent}px">
       <button class="rd-folder-toggle" type="button" style="border:0;background:transparent;padding:0;width:19px;min-width:19px;cursor:pointer" data-action="toggle-folder" data-id="${c.key}"
         title="${subs.length?(expanded?'收起':'展开')+'子文件夹':'无子文件夹'}" aria-label="${v(subs.length?(expanded?'收起':'展开')+' '+c.name:'无下级目录')}"
         ${!subs.length?'disabled':''}>${subs.length?rdIcon(expanded?"down":"chevron"):""}</button>
       <button class="rd-folder-label" type="button" data-action="choose-folder" data-id="${c.key}"
          title="${v(c.name)}" style="display:flex;align-items:center;gap:7px;flex:1;min-width:0;text-align:left;overflow:hidden;border:0;background:transparent;padding:5px 3px;cursor:pointer">
          <span class="rd-folder-icon">${rdIcon(subs.length&&expanded?"folderOpen":"folder")}</span>
          <span class="rd-folder-text" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0">${v(c.name)}</span>
          <span class="rd-folder-badge">${exact}</span>
       </button>
     </div>
     ${subs.length&&expanded?`<div class="rd-folder-children" role="group" style="display:block">${subs.map(s=>nested(s,depth+1)).join('')}</div>`:''}
   </div>`;
 }
 const libraryHTML=D.libraries.map(lib=>{
   const inside=D.collections.filter(c=>c.libraryID===lib.id);
   const roots=inside.filter(c=>!c.parentKey||!inside.some(y=>y.key===c.parentKey));
   return `<div class="rd-folder-group"><div class="rd-folder-group-title">${rdIcon("library")} ${v(lib.name)}</div>
     ${roots.map(c=>nested(c,0)).join('')}
     ${!roots.length?'<div class="tiny" style="padding:10px">没有收藏夹</div>':''}</div>`;
 }).join('');
 return `<div class="rd-folder-tree" role="tree">
  <button class="rd-all-folders ${D.collectionID==null?'selected':''}" type="button"
    data-action="choose-folder" data-id=""><span class="rd-folder-icon">${rdIcon("library")}</span> 全部 Zotero 文献 <small>${D.items.length}</small></button>
  ${libraryHTML}
 </div>`;
}

function selectedFolderLabel(){
 if(D.collectionID==null)return "全部 Zotero 文献";
 const col=D.collections.find(x=>x.key===D.collectionID);
 return col?col.name:"已选择的文件夹";
}
function library(){
 return `<div class="library-layout rd092-split rd21-library-workspace" data-split="library">
  <aside class="folder-panel">
   <div class="folder-panel-top">
    <strong>我的 Zotero 文件夹</strong>
    <span class="pill">${D.collections.length} 个</span>
   </div>
   <div class="folder-scroller">${collectionTree()}</div>
  </aside>
  ${rd092Grip("folder","Zotero 文件夹目录宽度")}
  <section class="library-results-panel">
   <div class="library-section-top">
    <div><h2>${v(selectedFolderLabel())}</h2></div>
    <span id="library-count" class="pill">${libFiltered().length} 篇</span>
   </div>
   <div class="rd21-library-tools">
   ${rd21Search("search-papers","搜索题名、作者、DOI 或笔记…",D.search)}
   <details class="rd10-filter" id="rd10-library-filter"><summary>筛选与范围 ${D.status||!D.includeChildren?"· 已启用":""}</summary><div class="rd10-filter-body">
    <select id="filter-status" class="select" aria-label="阅读状态">
    <option value="">全部阅读状态</option>${["待读","阅读中","已精读"].map(t=>`<option value="${t}" ${D.status===t?"selected":""}>${t}</option>`).join("")}</select>
   <div class="library-summary">
   ${D.collectionID!=null?`<label class="folder-option"><input type="checkbox" id="include-subfolders"
     ${D.includeChildren?"checked":""}/> 包含子文件夹</label>`:""}
    ${btn("清除筛选","clear-filters",'',"quiet small")}</div>
</div></details></div>
   <div id="library-results">${libraryList()}</div>
  </section>
 </div>`;
}
function savedRows(){
 const grouped=new Map();
 for(const [key,n] of Object.entries(D.db.notes||{})){
  const excerptText=(Array.isArray(n.excerpts)?n.excerpts:[])
    .map(e=>[e.text,e.comment].map(x=>String(x||"").trim()).filter(Boolean).join(" ")).join(" ");
  const text=[n.freeText,...Object.values(n.analysis||{}),...Object.values(n.custom||{}),excerptText]
    .map(x=>String(x||"").trim()).filter(Boolean).join(" ");
  if(!text&&!n.status&&!n.priority&&!n.tags)continue;
  grouped.set(key,{key,general:n,sections:[],updated:n.updated||"",preview:text});
 }
 for(const [id,n] of Object.entries(D.db.sectionNotes||{})){
  const i=id.indexOf("|");if(i<0)continue;
  const secID=id.slice(0,i),key=id.slice(i+1);
  if(!n.text && !Object.values(n.values||{}).some(x=>String(x).trim()))continue;
  const group=grouped.get(key)||{key,general:null,sections:[],updated:"",preview:""};
  group.sections.push({section:secID,text:n.text||"",values:n.values||{},updated:n.updated||""});
  if((n.updated||"")>group.updated)group.updated=n.updated||"";
  if(!group.preview)group.preview=n.text||Object.values(n.values||{}).join(" ");
  grouped.set(key,group);
 }
 return [...grouped.values()].sort((a,b)=>(b.updated||"").localeCompare(a.updated||""));
}
function notePickerRow(r){
 const p=D.items.find(x=>RDCore.ref(x)===r.key),n=r.general||{},meta=p||n.metadata||{},title=meta.title||"原 Zotero 条目已移除";
 return `<button type="button" class="rd-note-picker ${r.key===D.selectedNote?"active":""}" data-action="show-note" data-key="${v(r.key)}" aria-current="${r.key===D.selectedNote}" title="${v(title)}">
   <span class="rd21-note-row-main"><span class="rd-note-picker-title">${v(title)}</span><span class="rd-note-picker-meta">${v([meta.authors,meta.year].filter(Boolean).join(" · ")||"题录信息未填写")}</span><span class="rd-note-picker-snippet">${v(short(rdMdPlain(r.preview||""),90))}</span></span>
   <span class="rd21-note-row-side" title="${v(n.status||"未设置阅读状态")}">${n.status?`<span class="rd21-note-state ${n.status==="已精读"?"rd21-status-done":""}">${v(n.status)}</span>`:""}${r.sections.length?`<span class="rd21-section-count" title="含 ${r.sections.length} 条小节笔记">${r.sections.length} 节</span>`:""}</span>
 </button>`;
}

function refreshNoteRow(key){
  try{
    const list=$("#note-results");if(!list)return;
    const r=savedRows().find(x=>x.key===key);if(!r)return;
    const row=Array.from(list.querySelectorAll('[data-action="show-note"]')).find(b=>b.dataset.key===key);if(!row)return;
    const parsed=new DOMParser().parseFromString("<!doctype html><html><body>"+notePickerRow(r)+"</body></html>","text/html");
    const t=parsed.body.firstElementChild;if(t)rdPatchNode(row,t);
  }catch(err){try{console.warn("[ResearchDesk] refreshNoteRow:",err);}catch(_){}}
}
function notes(){
 const allNotes=savedRows(),q=D.noteQuery.trim().toLowerCase();
 // 索引预查：按 query 获取候选 key 集合，索引未就绪时回退到全文扫描。
  const idxResult=q?RDCore.searchIndex(q):null;
  const matched=allNotes.filter(record=>{
  const paper=D.items.find(x=>RDCore.ref(x)===record.key);
   const n=D.db.notes[record.key]||{};
   return (!D.noteStatus||n.status===D.noteStatus)&&(!D.notePriority||n.priority===D.notePriority)&&
     (!q||(idxResult?idxResult.has(record.key):RDCore.noteSearchText(D.db,record.key,paper||{}).includes(q)));
 });
  if(D.noteSort==="year")matched.sort((a,b)=>String(D.items.find(p=>RDCore.ref(p)===b.key)?.year||"").localeCompare(String(D.items.find(p=>RDCore.ref(p)===a.key)?.year||"")));
  if(!matched.some(n=>n.key===D.selectedNote))D.selectedNote=matched[0]?.key||'';
 const current=matched.find(x=>x.key===D.selectedNote);
 const sectionCount=Object.values(D.db.sectionNotes||{}).filter(n=>n.text||Object.values(n.values||{}).some(Boolean)).length;
 return `<div class="rd-note-workspace rd092-split rd21-notes-workspace" data-split="notes">
    <aside class="rd-note-sidebar">
      <div class="rd21-notes-title"><strong>文献笔记</strong><span id="rd-note-match-count" class="tiny">${matched.length} 篇</span></div>
      <div class="rd-note-filter">${rd21Search("search-notes","搜索论文、笔记或小节…",D.noteQuery)}
         <details class="rd10-filter" id="rd10-note-filter"><summary>筛选与排序 ${D.noteStatus||D.notePriority||D.noteSort==="year"?"· 已启用":""}</summary><div class="rd080-note-filters">
          <select id="rd-note-status" class="select">${["","待读","阅读中","已精读"].map(x=>`<option value="${v(x)}" ${x===D.noteStatus?"selected":""}>${v(x||"全部状态")}</option>`).join("")}</select>
          <select id="rd-note-priority" class="select">${["","普通","重点","必读"].map(x=>`<option value="${v(x)}" ${x===D.notePriority?"selected":""}>${v(x||"全部优先级")}</option>`).join("")}</select>
          <select id="rd-note-sort" class="select"><option value="updated">最近修改</option><option value="year" ${D.noteSort==="year"?"selected":""}>年份降序</option></select>
         </div></details></div>
      <div id="note-results" class="rd-note-items">
        ${matched.map(notePickerRow).join('')||'<div class="empty"><h3>尚无笔记</h3><p>可先打开 Zotero 文献添加一句阅读心得。</p></div>'}
      </div>
    </aside>
    ${rd092Grip("note","文献笔记列表宽度")}
    <article class="rd-note-detail" id="note-detail">
      ${current?(D.inlineEdit===current.key?inlineNoteEditor(current):noteDetail(current)):`<div class="rd-note-no-selection"><span>✎</span>
        <h2>这里将展示完整笔记</h2><p>选择左侧已有笔记，或进入 Zotero 文件夹开始阅读。</p>
        ${btn('浏览 Zotero 文献','go-library','','primary')}</div>`}
    </article>
  </div>`;
}
function noteDetail(r){
const p=D.items.find(x=>RDCore.ref(x)===r.key);
  const n=RDCore.normalizeNote(D.db.notes[r.key]);
 const groups=rd14ActiveEntries(n).map(f=>[f.name,rd14EntryValue(n,f)]).filter(x=>String(x[1]??"").trim());
 const history=rd14HistoricalEntries(n),template=D.db.templates.find(t=>t.id===n.templateId);
 return `<div class="rd-paper-detail rd21-note-reader">
   <div class="rd-note-headline">
     <h2>${v(p?.title||n.metadata?.title||'[Zotero 中已移除] '+r.key)}</h2>
     <div class="rd-note-title-meta">${v(p?.authors||n.metadata?.authors||'作者未填写')} · ${v(p?.year||n.metadata?.year||'年份未知')} · ${v(p?.journal||n.metadata?.journal||'来源未填写')}</div>
     <div class="rd-note-pills"><span>${v(n.status||'未设阅读状态')}</span>
       ${n.priority?`<span>${v(n.priority)}</span>`:''}<span>最近记录 ${v((r.updated||'').slice(0,10)||'—')}</span></div>
     <div class="rd-note-commands">
       ${btn('编辑笔记','inline-edit',`data-key="${v(r.key)}"`,'primary small')}
       ${rd092More("更多",
         btn('历史版本','note-history',`data-key="${v(r.key)}"`,'small')+
         btn('导出 Markdown','export-note-md',`data-key="${v(r.key)}"`,'small')+
         btn('添加摘录','add-excerpt',`data-key="${v(r.key)}"`,'small')+
         btn('删除这篇笔记','delete-note',`data-key="${v(r.key)}"`,'danger small'))}
     </div>

   </div>
   <div class="rd21-note-body" tabindex="0" aria-label="笔记阅读区"><details class="rd092-note-meta"><summary>题录详情</summary><div class="rd-note-information">
      <div><span>DOI</span><strong>${v(p?.doi||'—')}</strong></div>
      <div><span>Zotero 文献编号</span><strong>${v(r.key)}</strong></div>
      <div><span>Zotero 标签</span><strong>${v((p?.tags||[]).join('，')||'—')}</strong></div>
   </div></details>
   ${groups.length?`<section class="rd-note-block rd21-structured-summary"><div class="rd21-summary-head"><strong>${v(template?.name||"研究分析")}</strong><span class="tiny">${groups.length} 项已记录</span></div>
       ${groups.map(([label,value])=>`<div class="rd-note-analysis">
         <h3>${v(label)}</h3>${rdMdBlock(value)}</div>`).join('')}
     </section>`:''}
   ${n.freeText?.trim()?`<details class="note-optional rd21-free-reader" id="rd21-free-${v(r.key)}" ${groups.length?"":"open"}><summary>自由笔记</summary><div class="note-optional-content">${rdMdBlock(n.freeText)}</div></details>`:''}
   ${rd14RenderHistory(n)}
     ${(n.excerpts||[]).length?`<details class="note-optional rd10-fold" id="rd10-excerpts-${v(r.key)}"><summary>原文摘录（${n.excerpts.length} 条）</summary><div class="note-optional-content">
      ${n.excerpts.map(e=>`<div class="rd-excerpt-item">
        <blockquote class="rd-excerpt-quote">${v(e.text)}</blockquote>
        ${e.comment?`<p class="rd-excerpt-comment">批注：${v(e.comment)}</p>`:''}
        <div class="rd-excerpt-meta"><span>${e.page?('第 '+v(e.page)+' 页'):'页码未知'} · ${v(e.source==='zotero-annotation'?'Zotero 批注':e.source==='manual'?'手动录入':'阅读器选区')} · ${v((e.at||'').slice(0,10))}</span>
          <span class="rd-excerpt-ops">${rd092More("更多",btn('归类…','recategorize-excerpt',`data-key="${v(r.key)}" data-id="${v(e.id)}"`,'small')+btn('删除','delete-excerpt',`data-key="${v(r.key)}" data-id="${v(e.id)}"`,'danger small'))}</span>
        </div>
      </div>`).join('')}</div></details>`:''}
   ${r.sections.length?`<details class="note-optional rd10-fold" id="rd10-related-${v(r.key)}"><summary>关联章节与小节笔记（${r.sections.length}）</summary><div class="note-optional-content">
    ${r.sections.map(item=>{
      const s=D.db.sections.find(x=>x.id===item.section);
      return `<div class="rd-note-chapter">
        <div class="rd-note-chapter-head"><div><span>☷</span><strong>${v(RDCore.sectionPath(D.db,item.section)||'旧版章节')}</strong></div>
        ${btn('编辑小节笔记','open-section-note',`data-key="${v(r.key)}" data-section="${v(item.section)}"`,'small')}</div>
        ${item.text?rdMdBlock(item.text):''}
        ${(s?.fields||[]).filter(f=>String(item.values?.[f.id]||'').trim()).map(f=>
          `<div class="rd-note-analysis"><h3>${v(f.name)}</h3>${rdMdBlock(item.values[f.id])}</div>`).join('')}
      </div>`;
    }).join('')}
   </div></details>`:''}
   ${!n.freeText?.trim()&&!groups.length&&!history.length&&!r.sections.length&&!(n.excerpts||[]).length?`<div class="plain-empty">这条文献目前只有阅读状态；你可以进入编辑页面填写阅读笔记。</div>`:''}
 </div></div>`;
}

function listEntities(kind){
 let records=D.db[kind],nodeName=kind==="categories"?"分类":kind==="chapters"?"章节":"项目";
 if(!records.length)return emptySmall("还没有"+nodeName,"不需要先建立结构。你可以直接阅读、记录笔记，准备好以后再添加。");
 const walk=(parent,level,visited)=>{
  return records.filter(x=>(x.parentId||"")===parent).map(x=>{
   if(visited.has(x.id))return "";
   let descendants=walk(x.id,level+1,new Set([...visited,x.id]));
   let refs=Object.values(D.db.notes).filter(n=>(n[kind==="categories"?"categoryIds":kind==="chapters"?"chapterIds":"projectIds"]||[]).includes(x.id)).length;
   return `<div class="unit-row" style="margin-left:${Math.min(level*17,70)}px">
     <span class="paper-symbol">${kind==="chapters"?"☷":kind==="projects"?"◇":"◈"}</span>
     <span class="unit-row-name">${v(x.name||"(未命名)")}<div class="unit-row-child">已关联 ${refs} 篇文献</div></span>
     <button class="link" data-action="rename-entity" data-kind="${kind}" data-id="${v(x.id)}">编辑</button>
     <button class="link" data-action="delete-entity" data-kind="${kind}" data-id="${v(x.id)}">删除</button></div>${descendants}`;
   }).join("");
 };
 let html=walk("",0,new Set());
 // Recover inconsistent orphaned nodes so the user can still edit them.
 let visibleIds=new Set();
 for(const r of records){if(!r.parentId||records.some(x=>x.id===r.parentId))visibleIds.add(r.id);}
 const orphan=records.filter(x=>x.parentId&&!records.some(q=>q.id===x.parentId));
 return `<div class="item-list">${html}${orphan.map(x=>`<div class="unit-row"><span class="unit-row-name">${v(x.name)} (上级不存在)</span>
 <button class="link" data-action="rename-entity" data-kind="${kind}" data-id="${v(x.id)}">修复</button></div>`).join("")}</div>`;
}
function organize(){
 return `${header("YOUR ORGANIZATION","分类与研究项目","分类与项目完全由你创建，不会预设专业、主题或标签。",
  btn("＋ 新建分类","new-entity",'data-kind="categories"',"primary"))}
  <div class="notice">自定义分类与 Zotero 自带的收藏夹、标签相互独立。你可以为同一篇论文关联多个分类及研究项目，而不改变 Zotero 的原有结构。</div>
  <div class="cols-two">
   <section class="panel"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><div><h2>我的分类</h2><div class="subtitle">${D.db.categories.length} 个 · 支持多层级</div></div>
    ${btn("＋ 新建","new-entity",'data-kind="categories"',"small")}</div>${listEntities("categories")}</section>
   <section class="panel"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><div><h2>研究项目</h2><div class="subtitle">${D.db.projects.length} 个 · 一个文献可关联多个项目</div></div>
    ${btn("＋ 新建","new-entity",'data-kind="projects"',"small")}</div>${listEntities("projects")}</section>
  </div>`;
}
function chapters(){
 return `${header("REVIEW OUTLINE","综述章节","章节标题与层级完全自定义，不预设任何学科目录。",
 btn("＋ 新建章节","new-entity",'data-kind="chapters"',"primary"))}
 <div class="notice">研究初期可以不建立任何章节。等研究方向逐渐明确后，再建立综述目录，将同一篇文献放入多个章节。</div>
 <section class="panel"><div style="display:flex;justify-content:space-between;gap:12px;align-items:center">
 <div><h2>我的综述结构</h2><div class="subtitle">${D.db.chapters.length} 个章节</div></div>
 ${btn("管理章节","new-entity",'data-kind="chapters"',"small")}</div>
 ${listEntities("chapters")}</section>`;
}

function projectSelected(){
 const live=D.db.projects.filter(x=>!x.archived);
 if(!live.length)return null;
 let selected=live.find(p=>p.id===D.selectedProject);
 if(!selected){selected=live[0];D.selectedProject=selected.id;}
 return selected;
}
function sectionSelected(project){
 if(!project)return null;
 const available=D.db.sections.filter(x=>x.projectId===project.id&&!x.archived);
 const selected=available.find(x=>x.id===D.selectedSection);
 return selected||null;
}
function sectionChildren(parentID,projectID,includingArchived=false){
 return D.db.sections.filter(s=>s.projectId===projectID&&
   (s.parentId||"")===(parentID||"") && (includingArchived||!s.archived))
   .sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0));
}
function projectSectionsTree(proj){
 const visited=new Set();
 function walk(node,depth){
   if(visited.has(node.id))return "";
   visited.add(node.id);
   const active=D.selectedSection===node.id;
   const count=(D.db.sectionPapers[node.id]||[]).length;
   const children=sectionChildren(node.id,proj.id);
   const expanded=!rd092FoldedSections.has(node.id);
   return `<div class="rd092-section-row ${active?"selected":""}" style="--depth:${Math.min(depth,6)}">
    ${children.length?`<button type="button" class="rd092-section-toggle" data-action="toggle-section-tree" data-id="${v(node.id)}" aria-expanded="${expanded}" title="${expanded?"收起":"展开"}子章节" aria-label="${expanded?"收起":"展开"} ${v(node.name)}">${rdIcon(expanded?"down":"chevron")}</button>`:'<span class="rd092-section-toggle-placeholder"></span>'}
    <button type="button" class="section-tree-row ${active?"selected":""}" data-action="choose-section" data-id="${v(node.id)}" title="${v(node.name)}">
    <span class="section-tree-icon">${rdIcon(children.length?"folder":"document")}</span>
    <span class="section-tree-name">${v(node.name)}</span><span class="section-tree-count">${count}</span></button>
    </div>${expanded?children.map(c=>walk(c,depth+1)).join(""):""}`;
 }
 const roots=sectionChildren("",proj.id).concat(D.db.sections.filter(s=>s.projectId===proj.id&&!s.archived&&
   s.parentId&&!D.db.sections.some(parent=>parent.id===s.parentId&&!parent.archived)));
 return roots.map(s=>walk(s,0)).join("");
}


function workspace(){
 const proj=projectSelected(),sec=sectionSelected(proj);
 const projects=D.db.projects.filter(p=>!p.archived);
 const allSections=proj?D.db.sections.filter(s=>s.projectId===proj.id&&!s.archived):[];
 const archived=D.db.projects.filter(p=>p.archived);
 return `${header("PROJECT RESEARCH WORKSPACE","论文项目与综述章节","")}
 <div class="project-workspace rd092-split rd10-project" data-split="project">
 <aside class="section-nav">
 <div class="pane-head"><strong>论文项目</strong>${rd092More("更多",btn("＋ 新建论文项目","new-project","","small")+(proj?btn("项目设置","edit-project",`data-id="${v(proj.id)}"`,"small"):""))}</div>
 <div class="rd10-project-select"><select class="select" id="rd092-project-select" aria-label="切换论文项目">${projects.length?projects.map(p=>`<option value="${v(p.id)}" ${p.id===proj?.id?"selected":""}>${v(p.name)}</option>`).join(""):'<option value="">暂无项目</option>'}</select></div>
 ${archived.length?`<details class="archived-box"><summary>已归档的项目（${archived.length}）</summary>${archived.map(p=>btn("恢复："+p.name,"restore-project",`data-id="${v(p.id)}"`,"small")).join("")}</details>`:""}
 <div class="pane-head rd10-chapter-head"><strong>章节目录</strong>${proj?btn("＋","new-section",`data-project="${v(proj.id)}" title="添加章节"`,"small"):""}</div>
 ${proj?`<div class="section-tree-list">${projectSectionsTree(proj)||'<div class="tiny" style="padding:14px 10px">暂无章节。</div>'}</div>
 <div class="section-nav-footer">${allSections.length} 个章节
 ${D.db.sections.some(s=>s.projectId===proj.id&&s.archived)?`<details class="archived-box"><summary>已归档的小节</summary>${D.db.sections.filter(s=>s.projectId===proj.id&&s.archived).map(s=>btn("恢复："+s.name,"restore-section",`data-id="${v(s.id)}"`,"small")).join("")}</details>`:""}</div>`:
 '<div class="empty-pane"><p>新建项目后即可添加章节。</p></div>'}
 </aside>
 ${rd092Grip("chapter","章节目录宽度")}
 <section class="section-content">
 ${!proj?`<div class="project-first"><div class="project-empty-icon">✧</div><h2>开始你的第一个研究项目</h2>${btn("＋ 新建论文项目","new-project","","primary")}</div>`:
 sec?sectionDetail(proj,sec):`<div class="project-first"><div class="project-empty-icon">${rdIcon("project")}</div><h2>${v(proj.name)}</h2>${proj.description?`<p>${v(proj.description)}</p>`:""}<p>选择左侧章节查看文献和笔记。</p>${btn("＋ 添加章节","new-section",`data-project="${v(proj.id)}"`,"primary small")}</div>`}
 </section></div>`;
}

function sectionComparisonMatrix(s,refs,map) {
 const fields=(s.fields||[]);
 if(!fields.length || !refs.length)return "";
 return `<section class="section-block matrix-block">
 <div class="block-top"><div><h3>本小节文献对照矩阵</h3>
  </div>
  <span class="pill blue">已关联 ${refs.length} 篇</span></div>
 <div class="matrix-scroll"><table class="matrix-table">
  <thead><tr><th>文献</th>${fields.map(f=>`<th>${v(f.name)}</th>`).join("")}</tr></thead>
  <tbody>${refs.map(refKey=>{
    const paper=map.get(refKey);
    const n=RDCore.sectionNote(D.db,s.id,refKey);
    return `<tr><th title="${v(paper?.title||refKey)}">
      ${v(short(paper?.title||refKey,65))}</th>
      ${fields.map(f=>`<td><button class="matrix-cell" type="button"
        data-action="open-section-note" data-section="${v(s.id)}" data-key="${v(refKey)}"
        title="点击编辑小节笔记">${v(n.values[f.id]||"＋ 点击记录")}</button></td>`).join("")}</tr>`;
  }).join("")}</tbody></table></div>
 </section>`;
}
function sectionDetail(proj,s){
 const joinedRefs=D.db.sectionPapers[s.id]||[];
 const map=new Map(D.items.map(p=>[RDCore.ref(p),p]));
 const scoped=D.db.sections.filter(x=>x.projectId===proj.id);
 const trail=RDCore.sectionPath(D.db,s.id);
 const fields=(s.fields||[]);
 return `<div class="section-detail">
 <div class="section-breadcrumb">${rdIcon("project")} ${v(proj.name)} <span> / </span>${v(trail)}</div>
 <div class="section-detail-head">
  <div><h2>${v(s.name||"未命名章节")}</h2>
  ${s.intro?`<p>${v(s.intro)}</p>`:""}</div>
  <div class="section-actions">
  ${btn("＋ 关联文献","link-papers",`data-id="${v(s.id)}"`,"primary small")}
  ${rd092More("更多",btn("＋ 子小节","new-section",`data-project="${v(proj.id)}" data-parent="${v(s.id)}"`,"small")+
   btn("编辑章节","edit-section",`data-id="${v(s.id)}"`,"small")+
   btn("配置分析字段","manage-section-fields",`data-id="${v(s.id)}"`,"small")+
   btn("删除章节","delete-section",`data-id="${v(s.id)}"`,"danger small"))}
  </div>
 </div>
 ${sectionComparisonMatrix(s,joinedRefs,map)}
 <div class="section-block">
  <div class="block-top"><div><h3>关联 Zotero 文献 <span class="count-tag">${joinedRefs.length}</span></h3>
  </div>
  </div>
  ${joinedRefs.length?`<div class="section-papers">${joinedRefs.map(key=>{
   const p=map.get(key),n=RDCore.sectionNote(D.db,s.id,key);
   const excerpt=n.text||Object.values(n.values).find(Boolean)||"点击写这篇文献在当前小节的阅读笔记";
   return `<article class="section-paper-row"><span class="paper-symbol">${rdIcon("document")}</span>
      <div class="section-paper-body"><strong>${v(p?.title||"[Zotero 原条目已移除] "+key)}</strong>
      <div class="tiny">${v(p?.authors||"")}　${v(p?.year||"")}</div>
      <div class="section-note-peek">${v(short(excerpt,110))}</div></div>
      ${btn("✎ 小节笔记","open-section-note",`data-section="${v(s.id)}" data-key="${v(key)}"`,"small")}
     </article>`;
  }).join("")}</div>`:
  `<div class="plain-empty with-icon">还没有关联文献。点击右上「关联文献」，从 Zotero 文件夹中选择论文。</div>`}
 </div>
 <details class="note-optional rd10-fold" id="rd10-section-fields"><summary>分析栏目（${fields.length}）</summary><div class="note-optional-content">
  <div class="block-top"><div><h3>分析栏目 <span class="count-tag">${fields.length}</span></h3></div>
  ${btn("＋ 配置字段","manage-section-fields",`data-id="${v(s.id)}"`,"small")}</div>
  <div class="section-field-list">${fields.length?fields.map(f=>`<span class="field-tag">◫ ${v(f.name)}</span>`).join("") :
    '<div class="plain-empty">暂时没有分析字段。可以只写自由笔记，或按需要添加。</div>'}</div>
 </div></details>
 </div>`;
}

// Project link dialog uses a temporary selection set. Filtering never loses
// checkmarks from other pages/folders; Save is an explicit transaction.
function projectEditor(id=null){
 const existing=D.db.projects.find(x=>x.id===id)||{name:"",description:""};
 const body=`<form id="project-form" data-id="${v(id||"")}">
  <div class="callout-light">项目相当于一篇论文或一个独立研究课题的工作空间。它不与 Zotero 文件夹绑定，可以从不同文件夹挑选文献。</div>
  ${input("项目名称（不限制研究主题）","name",existing.name,"例如：我的毕业论文、技术创新、产业政策研究…")}
  ${textarea("项目说明（可留空）","description",existing.description||"","一句话说明这个课题要研究什么")}
 </form>`;
 modal(id?"编辑论文项目":"新建论文项目","RESEARCH PROJECT",body,
 `${id?btn("删除项目","delete-project",`data-id="${v(id)}"`,"danger"):"<span></span>"}
 <div>${btn("取消","close-modal")}${btn("保存项目","save-project",'',"primary")}</div>`);
}
async function saveProject(){
 const form=$("#project-form");if(!form)return;
 const id=form.dataset.id;
 const existing=D.db.projects.find(x=>x.id===id);
 const name=form.elements.namedItem("name").value.trim()||"未命名研究项目";
 const description=form.elements.namedItem("description").value;
 if(existing){existing.name=name;existing.description=description;}
 else{
   const project={id:RDCore.uid(),name,description};
   D.db.projects.push(project);D.selectedProject=project.id;D.selectedSection="";
 }
 await persist();$("#modal-root").replaceChildren();navigate("workspace");toast("研究项目已保存");
}
function sectionEditor(projectID,parentID="",id=null){
 const project=D.db.projects.find(p=>p.id===projectID);
 if(!project)return toast("请先新建研究项目");
 const existing=D.db.sections.find(s=>s.id===id)||{name:"",parentId:parentID,intro:""};
 const eligible=D.db.sections.filter(s=>s.projectId===projectID&&!s.archived&&s.id!==id
    && !(id&&isDescendant(D.db.sections,s.id,id)));
 const parents=[["","顶层章节"],...eligible.map(s=>[s.id,RDCore.sectionPath(D.db,s.id)])];
 const body=`<form id="section-form" data-id="${v(id||"")}" data-project="${v(projectID)}">
  <div class="callout-light">支持任意层级：例如「第二章 文献综述 → 2.1 相关研究 → 2.1.1 某个问题」。章节名称完全自定义。</div>
  ${input("章节或小节标题","name",existing.name,"如：相关研究、研究述评…")}
  ${select("所属上级章节","parentId",parents,existing.parentId||"")}
  ${textarea("章节概述（可留空）","intro",existing.intro||"","写这一小节准备讨论什么")}
 </form>`;
 modal(id?"编辑章节或小节":"新增章节或小节","REVIEW OUTLINE",body,
 `${id?btn("删除章节","delete-section",`data-id="${v(id)}"`,"danger"):"<span></span>"}
 <div>${btn("取消","close-modal")}${btn("保存章节","save-section",'',"primary")}</div>`);
}
async function saveSection(){
 const form=$("#section-form");if(!form)return;
 const id=form.dataset.id,projectId=form.dataset.project;
 const name=form.elements.namedItem("name").value.trim()||"未命名章节";
 const parentId=form.elements.namedItem("parentId").value;
 const intro=form.elements.namedItem("intro").value;
 if(id && (parentId===id||isDescendant(D.db.sections,parentId,id)))return toast("不能让章节成为自身子章节");
 let s=D.db.sections.find(x=>x.id===id);
 if(s){Object.assign(s,{name,parentId,intro});}
 else{
  s={id:RDCore.uid(),projectId,parentId,name,intro,order:D.db.sections.length,fields:[]};
  D.db.sections.push(s);
 }
 D.selectedProject=projectId;D.selectedSection=s.id;
 await persist();$("#modal-root").replaceChildren();navigate("workspace");toast("章节结构已保存");
}
async function archiveProject(id){
 if(!await rdConfirm("归档这个论文项目？归档后将从工作区隐藏，但研究笔记不会被删除，JSON 完整备份仍然保留数据。"))return;
 const p=D.db.projects.find(x=>x.id===id);if(p)p.archived=true;
 D.selectedProject="";D.selectedSection="";
 await persist();$("#modal-root").replaceChildren();render();toast("项目已归档");
}
async function archiveSection(id){
 if(!await rdConfirm("归档这个小节？已保存的笔记和关联信息将被保留。"))return;
 const s=D.db.sections.find(x=>x.id===id);if(s)s.archived=true;
 D.selectedSection="";
 await persist();$("#modal-root").replaceChildren();render();toast("小节已归档");
}
function subordinateSectionIDs(rootID){
 const ids=new Set([rootID]);
 let change=true;
 while(change){change=false;for(const s of D.db.sections){
   if(s.parentId&&ids.has(s.parentId)&&!ids.has(s.id)){ids.add(s.id);change=true;}
 }}
 return ids;
}
async function deleteSectionsCascade(ids){
 for(const id of ids){
   delete D.db.sectionPapers[id];
   for(const noteKey of Object.keys(D.db.sectionNotes||{}))if(noteKey.startsWith(id+'|'))delete D.db.sectionNotes[noteKey];
 }
 D.db.sections=D.db.sections.filter(s=>!ids.has(s.id));
 D.db.chapters=D.db.chapters.filter(s=>!ids.has(s.id));
 for(const n of Object.values(D.db.notes||{}))
   n.chapterIds=(n.chapterIds||[]).filter(id=>!ids.has(id));
}
async function deleteSection(id){
 const selected=D.db.sections.find(s=>s.id===id);if(!selected)return;
 const ids=subordinateSectionIDs(id);
 const count=Object.keys(D.db.sectionNotes||{}).filter(k=>[...ids].some(i=>k.startsWith(i+'|'))).length;
 const linked=[...ids].reduce((sum,i)=>sum+(D.db.sectionPapers?.[i]||[]).length,0);
 if(!await rdConfirm(`将「${selected.name}」移入回收站？\n\n影响范围：\n• ${ids.size-1} 个下级小节\n• ${count} 份小节笔记\n• ${linked} 条小节与文献的关联\n\nZotero 文献与普通阅读笔记不会被删除。\n这是可恢复操作；建议先导出 JSON 备份。`))return;
 // Full snapshot for undo, including all descendant sections, notes and links.
 const snapshot={id:RDCore.uid(),kind:"sections",name:selected.name,
   at:RDCore.formatTime(),
   sections:RDCore.clone(D.db.sections.filter(s=>ids.has(s.id))),
   sectionNotes:{},sectionPapers:{},
   projectPapers:RDCore.clone(D.db.projectPapers||{})};
 for(const [k,val] of Object.entries(D.db.sectionNotes||{}))
   if([...ids].some(i=>k.startsWith(i+'|')))snapshot.sectionNotes[k]=RDCore.clone(val);
 for(const i of ids)if(D.db.sectionPapers?.[i])snapshot.sectionPapers[i]=RDCore.clone(D.db.sectionPapers[i]);
 (D.db.trash=D.db.trash||[]).unshift(snapshot);
 await deleteSectionsCascade(ids);
 if(ids.has(D.selectedSection))D.selectedSection='';
 await persist();$('#modal-root').replaceChildren();navigate('workspace');toast('已移入回收站，可在设置页还原');
}
async function deleteProject(id){
 const project=D.db.projects.find(p=>p.id===id);if(!project)return;
 const ids=new Set(D.db.sections.filter(s=>s.projectId===id).map(s=>s.id));
 const count=Object.keys(D.db.sectionNotes||{}).filter(k=>[...ids].some(i=>k.startsWith(i+'|'))).length;
 const linked=(D.db.projectPapers?.[id]||[]).length+
   [...ids].reduce((sum,i)=>sum+(D.db.sectionPapers?.[i]||[]).length,0);
 if(!await rdConfirm(`将整个论文项目「${project.name}」移入回收站？\n\n影响范围：\n• ${ids.size} 个章节与小节\n• ${count} 份小节笔记\n• ${linked} 条文献关联\n\nZotero 文献和通用阅读笔记会保留。\n这是可恢复操作；建议先导出 JSON 备份。`))return;
 const snapshot={id:RDCore.uid(),kind:"project",name:project.name,
   at:RDCore.formatTime(),
   project:RDCore.clone(project),
   sections:RDCore.clone(D.db.sections.filter(s=>ids.has(s.id))),
   sectionNotes:{},sectionPapers:{},projectPapers:RDCore.clone(D.db.projectPapers?.[id]||[])};
 for(const [k,val] of Object.entries(D.db.sectionNotes||{}))
   if([...ids].some(i=>k.startsWith(i+'|')))snapshot.sectionNotes[k]=RDCore.clone(val);
 for(const i of ids)if(D.db.sectionPapers?.[i])snapshot.sectionPapers[i]=RDCore.clone(D.db.sectionPapers[i]);
 (D.db.trash=D.db.trash||[]).unshift(snapshot);
 await deleteSectionsCascade(ids);
 D.db.projects=D.db.projects.filter(p=>p.id!==id);
 delete D.db.projectPapers[id];
 for(const n of Object.values(D.db.notes||{}))n.projectIds=(n.projectIds||[]).filter(p=>p!==id);
 if(D.selectedProject===id){D.selectedProject='';D.selectedSection='';}
 await persist();$('#modal-root').replaceChildren();navigate('workspace');toast('项目已移入回收站，可还原');
}
function sectionFieldsEditor(id){
 const s=D.db.sections.find(x=>x.id===id);if(!s)return;
 const list=(s.fields||[]).map(f=>`<div class="unit-row" style="margin-bottom:8px">
  <span class="paper-symbol">◫</span><div class="unit-row-name">${v(f.name)}
  <small style="display:block">${v(f.type==="textarea"?"长文本":f.type==="text"?"短文本":f.type==="select"?"单选":f.type)}</small></div>
  ${btn("移除","remove-section-field",`data-section="${v(s.id)}" data-field="${v(f.id)}"`,"danger small")}</div>`).join("");
 const body=`<div class="callout-light">这里只管理「${v(s.name)}」小节的分析栏目，不会修改其他章节。所有新建字段允许空白，删除字段时不会立即清理以前的笔记数据。</div>
 <div id="section-field-existing" style="margin:15px 0">${list||'<div class="plain-empty">目前没有字段。</div>'}</div>
 <form id="section-field-form" data-section="${v(id)}">
  ${input("添加栏目名称","name","","例如：理论解释、变量定义、研究结论…")}
  ${select("栏目类型","type",[["textarea","长文本（推荐）"],["text","短文本"],["number","数字"],["date","日期"],["select","单选"]],"textarea")}
  ${textarea("单选项（只有单选类型需要）","options","","每行一个")}
 </form>`;
 modal("配置小节分析栏目","CUSTOM SECTION FIELDS",body,
 `<span class="tiny">栏目与当前小节关联</span><div>${btn("返回章节","close-modal")}
 ${btn("＋ 添加栏目","save-section-field",'',"primary")}</div>`);
}
async function addSectionField(){
 const form=$("#section-field-form");if(!form)return;
 const s=D.db.sections.find(x=>x.id===form.dataset.section);
 if(!s)return;
 const name=form.elements.namedItem("name").value.trim();
 if(!name)return toast("请先填写栏目名称");
 s.fields=s.fields||[];
 s.fields.push({id:RDCore.uid(),name,type:form.elements.namedItem("type").value,
   options:form.elements.namedItem("options").value.split(/[\r\n]+/).map(x=>x.trim()).filter(Boolean)});
 await persist();$("#modal-root").replaceChildren();render();sectionFieldsEditor(s.id);toast("新栏目已添加");
}
async function removeSectionField(secID,fieldID){
 const s=D.db.sections.find(x=>x.id===secID);if(!s)return;
 if(!await rdConfirm("移除这一栏吗？以前的填写内容会保留在 JSON 备份数据中，但界面暂不展示。"))return;
 s.fields=(s.fields||[]).filter(f=>f.id!==fieldID);
 await persist();$("#modal-root").replaceChildren();render();sectionFieldsEditor(secID);toast("已移除栏目");
}

function linkPaperModal(sectionID){
 const sec=D.db.sections.find(s=>s.id===sectionID);
 if(!sec)return toast("请先选择一个章节");
 D.linkSection=sectionID;
 D.linkQuery="";
 D.linkFolder=D.collectionID==null?"":D.collectionID;
 D.linkSelections=new Set(D.db.sectionPapers[sectionID]||[]);
 const body=`<div class="callout-light">先选一个 Zotero 文件夹，也可以搜索题名、作者或 DOI。勾选的文献会关联到「${v(RDCore.sectionPath(D.db,sec.id))}」，不会从 Zotero 文件夹移动或复制。</div>
 <div class="field-row" style="margin:12px 0 9px">
  <div class="field"><label>从哪个 Zotero 文件夹选择</label>
  <select class="select" id="link-folder" style="width:100%">
  <option value="">全部 Zotero 文献</option>
  ${D.collections.map(c=>`<option value="${c.key}" ${c.key===D.linkFolder?"selected":""}>${v("　".repeat(Math.min(c.level,5))+c.name)}</option>`).join("")}</select></div>
  <div class="field"><label>搜索文献</label><input class="input" id="link-search" placeholder="标题、作者、DOI…"/></div>
 </div>
 <div id="link-selection-list" class="link-selection-list"></div>`;
 const foot=`<span class="tiny" id="link-chosen-count">已选择 ${D.linkSelections.size} 篇</span>
 <div>${btn("取消","close-modal")}${btn("保存关联文献","save-linked-papers",'',"primary")}</div>`;
 modal("关联 Zotero 文献","PROJECT SECTION",body,foot);
 renderLinkList();
}
function linkVisible(){
 const query=(D.linkQuery||"").toLowerCase();
 const folder=D.linkFolder?Number(D.linkFolder):null;
 const allowed=folder?RDCore.descendantsOf(D.collections,folder):null;
 return D.items.filter(p=>
   (!allowed||(p.collectionKeys||[]).some(k=>allowed.has(k))) &&
   (!query||[p.title,p.authors,p.doi].some(x=>String(x||"").toLowerCase().includes(query))));
}
function renderLinkList(){
 const el=$("#link-selection-list");
 if(!el)return;
 const shown=linkVisible().slice(0,120);
 patchHTML(el, shown.length?shown.map(p=>{
   const ref=RDCore.ref(p),selected=D.linkSelections.has(ref);
   return `<label class="link-pick-row ${selected?"selected":""}">
    <input type="checkbox" data-link-paper="${v(ref)}" value="${v(ref)}" ${selected?"checked":""}/>
    <span><strong>${v(p.title||"无标题")}</strong>
    <small>${v(short(p.authors||"",55))} · ${v(p.year||"")}</small></span></label>`;
 }).join(""):'<div class="plain-empty">该筛选条件下没有文献，请修改文件夹或搜索词。</div>');
 const countEl=$("#link-chosen-count");if(countEl)countEl.textContent=`已选择 ${D.linkSelections.size} 篇`;
}
async function saveLinkedPapers(){
 const sec=D.db.sections.find(s=>s.id===D.linkSection);if(!sec)return;
 const keys=[...D.linkSelections];
 D.db.sectionPapers[sec.id]=keys;
 const old=new Set(D.db.projectPapers[sec.projectId]||[]);
 for(const key of keys)old.add(key);
 D.db.projectPapers[sec.projectId]=[...old];
 await persist();
 D.selectedProject=sec.projectId;D.selectedSection=sec.id;
 $("#modal-root").replaceChildren();navigate("workspace");
 toast("已关联 "+keys.length+" 篇 Zotero 文献");
}
function sectionNoteEditor(sectionID,refText){
 const sec=D.db.sections.find(s=>s.id===sectionID);
 if(!sec)return toast("找不到这个章节，可能已从旧版项目中删除");
 const p=D.items.find(x=>RDCore.ref(x)===refText);
 const n=RDCore.sectionNote(D.db,sectionID,refText);
 D.currentSectionNote={sectionID,refText};
 const fields=sec.fields||[];
 const body=`<div class="editor-head">
  <div class="section-breadcrumb">${v(D.db.projects.find(x=>x.id===sec.projectId)?.name||"论文项目")} / ${v(RDCore.sectionPath(D.db,sectionID))}</div>
  <h2 class="editor-title">${v(p?.title||"原 Zotero 文献已移除："+refText)}</h2>
  <div class="editor-meta">${v(p?.authors||"")} · ${v(p?.year||"")}</div>
 </div>
 <form id="section-note-form" data-section="${v(sectionID)}" data-key="${v(refText)}">
   <fieldset><legend>这篇文献在本小节的研究笔记</legend>
    <div class="callout-light" style="margin-bottom:13px">
    同一篇文献在不同综述章节可以有不同的笔记。你可以只写一句话，所有分析栏目都可以为空。</div>
    ${textarea("小节笔记 / 文献比较 / 综述写作素材","text",n.text||"","在这个章节里，这篇论文给了我什么观点、方法或启发？")}
   </fieldset>
   ${fields.length?`<fieldset><legend>当前小节的自定义分析栏目</legend>
    ${fields.map(f=>`<div class="field">
     <label>${v(f.name)}（可留空）</label>
     ${f.type==="select"?`<select class="select" data-section-field="${v(f.id)}" style="width:100%">
       <option value="">不填写</option>${(f.options||[]).map(o=>`<option value="${v(o)}" ${n.values[f.id]===o?"selected":""}>${v(o)}</option>`).join("")}</select>`:
     f.type==="textarea"?`<textarea class="textarea" data-section-field="${v(f.id)}"
        placeholder="可留空">${v(n.values[f.id]||"")}</textarea>`:
     `<input class="input" type="${f.type==="date"?"date":f.type==="number"?"number":"text"}"
       data-section-field="${v(f.id)}" value="${v(n.values[f.id]||"")}" placeholder="可留空"/>`}
     </div>`).join("")}
   </fieldset>`:""}
 </form>`;
 modal("章节笔记","SECTION-BASED READING NOTE",body,
 `<span id="section-note-feedback" class="tiny">自动保存 · 字段均可留空</span>
 <div>${btn("取消 / 返回","close-modal")}${btn("保存小节笔记","save-section-note",'',"primary")}</div>`);
}
let sectionSaveTimer=null;
function collectSectionNote(){
 const form=$("#section-note-form");if(!form)return null;
 const sectionID=form.dataset.section,refText=form.dataset.key;
 const current=RDCore.sectionNote(D.db,sectionID,refText);
 current.text=form.elements.namedItem("text")?.value||"";
 for(const f of all("[data-section-field]"))current.values[f.dataset.sectionField]=f.value;
 current.updated=RDCore.formatTime();
 return {id:RDCore.sectionNoteID(sectionID,refText),value:current};
}
async function saveSectionNote(){
 if(sectionSaveTimer){clearTimeout(sectionSaveTimer);sectionSaveTimer=null;}
 const result=collectSectionNote();if(!result)return;
 D.db.sectionNotes[result.id]=result.value;
 await persist();
 const field=$("#section-note-feedback");if(field)field.textContent="✓ 章节笔记已保存";
}
function scheduleSectionNoteSave(){
 const fb=$("#section-note-feedback");if(fb)fb.textContent="正在编辑…";
 clearTimeout(sectionSaveTimer);
 sectionSaveTimer=setTimeout(()=>saveSectionNote().catch(err=>toast(err.message)),700);
}
// v0.9.10.1 — select several chapters without duplicating a paper or its note.
let rd18Picker=null,rd18Busy=false;
function linkFromPaper(refText){
 const groups=RDCore.sectionLinkGroups(D.db,refText);
 if(!groups.length)return toast("请先在「论文项目与章节」建立至少一个未归档章节");
 rd18Picker={key:refText,selected:new Set(),collapsedProjects:new Set(),collapsedSections:new Set(),query:"",session:rd16Session};
 const p=rd16Paper(refText);
 modal("关联论文章节","LINK PAPER TO OUTLINE",`<form id="rd18-link-form" data-key="${v(refText)}">
 <div class="rd18-link-intro"><strong>${v(p?.title||refText)}</strong><p class="tiny">一次选择多个章节；父章节与子章节独立勾选。通用笔记保持唯一，各章节可分别记录用途。</p></div>
 <div class="field rd18-search"><label for="rd18-chapter-query">查找章节</label><input type="search" id="rd18-chapter-query" class="input" placeholder="搜索项目名称、章节名称或编号…"/></div>
 <div id="rd18-chapter-summary" class="rd18-chapter-summary" aria-live="polite"></div>
 <div id="rd18-chapter-tree" class="rd18-chapter-tree"></div></form>`,
 `<span id="rd18-footer-count" class="tiny" aria-live="polite"></span><div>${btn("取消","close-modal")}${btn("加入所选章节（0）","save-link-one",'id="rd18-link-confirm" disabled',"primary")}</div>`);
 $("#rd18-link-form")?.addEventListener("submit",e=>e.preventDefault());
 rd18PaintChapters();
}
function rd18UpdateChapterCount(){
 const st=rd18Picker;if(!st||!$("#rd18-link-form"))return;
 const existing=D.db.sections.filter(sec=>(D.db.sectionPapers[sec.id]||[]).includes(st.key)).length;
 const count=st.selected.size;
 $("#rd18-chapter-summary").textContent=`已有 ${existing} 个关联 · 本次新选 ${count} 个章节`;
 $("#rd18-footer-count").textContent=count?`已选择 ${count} 个新章节`:"请选择需要关联的章节";
 const b=$("#rd18-link-confirm");b.disabled=!count;b.textContent=`加入所选章节（${count}）`;
}
function rd18PaintChapters(){
 const st=rd18Picker,host=$("#rd18-chapter-tree");if(!st||!host)return;
 const groups=RDCore.sectionLinkGroups(D.db,st.key),q=st.query.normalize("NFKC").trim().toLocaleLowerCase();
 const terms=q.split(/\s+/).filter(Boolean),matches=text=>terms.every(t=>text.normalize("NFKC").toLocaleLowerCase().includes(t));
 const eligible=new Set(groups.flatMap(g=>g.nodes.filter(n=>!n.linked).map(n=>n.id)));
 for(const id of [...st.selected])if(!eligible.has(id))st.selected.delete(id);
 const visibleGroups=groups.map(g=>{
   const hits=new Set();
   for(const n of g.nodes)if(!q||matches(g.name+" / "+n.path)){
     hits.add(n.id);for(const id of n.ancestors)hits.add(id);
   }
   if(!hits.size)return "";
   const expanded=!!q||!st.collapsedProjects.has(g.id);
   const rows=expanded?g.nodes.filter(n=>hits.has(n.id)&&(q||!n.ancestors.some(id=>st.collapsedSections.has(id)))).map(n=>{
     const childOpen=!!q||!st.collapsedSections.has(n.id),selected=st.selected.has(n.id);
     return `<div class="rd18-chapter-row ${n.linked?"rd18-linked":""} ${selected?"rd18-selected":""}" style="--rd18-depth:${Math.min(n.depth,8)}">
     ${n.hasChildren?`<button type="button" class="rd18-tree-toggle" data-action="rd18-toggle-branch" data-id="${v(n.id)}" aria-expanded="${childOpen}" aria-label="${childOpen?"收起":"展开"} ${v(n.name)}" ${q?"disabled":""}>${rdIcon(childOpen?"down":"chevron")}</button>`:'<span class="rd18-tree-spacer"></span>'}
     <label class="rd18-chapter-label" title="${v(n.path)}"><input type="checkbox" data-rd18-section="${v(n.id)}" ${n.linked||selected?"checked":""} ${n.linked?"disabled":""}/>
       <span class="rd18-chapter-name">${v(n.name)}</span>${n.linked?'<span class="rd18-linked-label">已关联</span>':""}</label></div>`;
   }).join(""):"";
   const chosen=g.nodes.filter(n=>st.selected.has(n.id)).length;
   return `<section class="rd18-project-group"><button type="button" class="rd18-project-toggle" data-action="rd18-toggle-project" data-id="${v(g.id)}" aria-expanded="${expanded}" ${q?"disabled":""}>
    ${rdIcon(expanded?"down":"chevron")}${rdIcon("project")}<strong>${v(g.name)}</strong><span class="tiny">${g.nodes.length} 个章节${chosen?" · 已选 "+chosen:""}</span></button>${rows}</section>`;
 }).join("");
 const main=host.closest(".drawer-main"),scroll=main?.scrollTop||0;
 mountHTML(host,visibleGroups||'<div class="rd18-empty">没有符合搜索条件的章节。</div>');
 if(main)main.scrollTop=scroll;
 rd18UpdateChapterCount();
}
function rd18ToggleTree(kind,id){
 const st=rd18Picker;if(!st||st.query.trim())return;
 const set=kind==="project"?st.collapsedProjects:st.collapsedSections;
 if(set.has(id))set.delete(id);else set.add(id);
 rd18PaintChapters();
}
function rd18ChangeSection(el){
 const st=rd18Picker;if(!st||el.disabled)return;
 const id=el.dataset.rd18Section;
 if(el.checked)st.selected.add(id);else st.selected.delete(id);
 el.closest(".rd18-chapter-row")?.classList.toggle("rd18-selected",el.checked);
 // Update the group badge without resetting checkboxes or losing focus.
 const group=el.closest(".rd18-project-group");
 if(group){
   const p=group.querySelector("[data-action='rd18-toggle-project']");
   const g=RDCore.sectionLinkGroups(D.db,st.key).find(x=>x.id===p?.dataset.id);
   if(g){const count=g.nodes.filter(n=>st.selected.has(n.id)).length;p.querySelector(".tiny").textContent=g.nodes.length+" 个章节"+(count?" · 已选 "+count:"");}
 }
 rd18UpdateChapterCount();
}
async function rd18PersistStage(staged,paperRef){
 if(rd18Busy||rd17Busy)throw Error("正在保存，请勿重复提交。");
 const form=$("#paper-form"),root=$("#modal-root");
 rd18Busy=true;
 if(form)form.inert=true;if(root)root.inert=true;
 try{
   // Use the verified backup + rollback path introduced for smart note import.
   await persist({tag:"section-links",protectHistory:true},staged);
   for(const k of ["sectionPapers","projectPapers","sectionNotes","trash"])D.db[k]=staged[k];
   try{RDCore.updateIndexForKey(D.db,paperRef,D.items.find(x=>RDCore.ref(x)===paperRef));}catch(_){}
 }finally{
   rd18Busy=false;
   if(form?.isConnected)form.inert=false;if(root)root.inert=false;
 }
}
async function saveLinkOne(){
 const st=rd18Picker,form=$("#rd18-link-form");
 if(!st||!form||rd18Busy||st.submitting||!st.selected.size)return;
 st.submitting=true;
 try{
 if(form.dataset.key!==st.key||st.session!==rd16Session||rd16Session?.key!==st.key)throw Error("当前文献已变化，请重新打开章节选择器。");
 await savePaper();
 if($("#rd18-link-form")!==form||rd18Picker!==st||rd16Session!==st.session)throw Error("文献或选择器已变化，请重新选择。");
 const result=RDCore.stageSectionLinks(D.db,st.key,[...st.selected]);
 if(!result.added.length){rd18PaintChapters();return toast("所选章节均已关联，无需重复添加。");}
 await rd18PersistStage(result.db,st.key);
 rd18Picker=null;$("#modal-root").replaceChildren();
 rd16UpdateSections();rd16Tab("section");render();
 toast(`已加入 ${result.added.length} 个章节`);
 await rdDeliverQueuedExcerpt();
 }finally{st.submitting=false;}
}
async function rd18Unlink(sectionID,paperRef){
 if(rd18Busy||rd17Busy||rd16Session?.key!==paperRef)return;
 const sec=D.db.sections.find(s=>s.id===sectionID);
 if(!sec||!(D.db.sectionPapers[sectionID]||[]).includes(paperRef))return toast("该章节关联已不存在。");
 const session=rd16Session;
 const has=Object.prototype.hasOwnProperty.call(D.db.sectionNotes,RDCore.sectionNoteID(sectionID,paperRef));
 const message=`解除与「${RDCore.sectionPath(D.db,sectionID)}」的关联？\n\n${has?"该小节笔记及关联将移入回收站，可在设置中还原。":"该关联将移入回收站，可在设置中还原。"}\n通用笔记、其他章节及论文项目的文献记录不受影响。`;
 if(!await rdConfirm(message))return;
 if(rd16Session!==session)return toast("当前文献已变化，未解除关联。");
 await savePaper();
 if(rd16Session!==session)return;
 const result=RDCore.stageSectionUnlink(D.db,paperRef,sectionID,rd16Paper(paperRef)?.title||paperRef);
 await rd18PersistStage(result.db,paperRef);
 rd16UpdateSections();render();
 toast("已解除章节关联，可在设置 → 回收站还原。");
 await rdDeliverQueuedExcerpt();
}
function rd18ToggleMeta(){
 if(!rd16Session)return;
 const panel=$("#rd18-meta-panel"),b=$("#rd18-meta-toggle");if(!panel||!b)return;
 const open=panel.hidden;
 rd16Session.metaOpen=open;panel.hidden=!open;b.setAttribute("aria-expanded",String(open));
 mountHTML(b.querySelector(".rd18-meta-chevron"),rdIcon(open?"down":"chevron"));
}

function ideas(){
 const kinds=["","待验证","重点跟进"],labels=["灵感收集","等待验证","重点跟进"];
 return `${header("RESEARCH IDEAS","研究线索","一句话也可以保存；把文献分歧逐渐发展成可检验的研究问题。",
 btn("＋ 记录想法","new-idea",'',"primary"))}

 <div class="cards-three">${kinds.map((k,i)=>{
  const sub=D.db.ideas.filter(x=>(x.stage||"")===k);
  return `<section class="kanban-col"><div class="kanban-header">${v(labels[i])}<span class="pill">${sub.length}</span></div>
  ${sub.map(x=>`<article class="kanban-card" data-action="edit-idea" data-id="${v(x.id)}" tabindex="0">
    <div class="kanban-card-title">${v(x.title||"未命名研究想法")}</div>
    <div class="kanban-card-desc">${v(short(x.body,110)||"点击打开，记录你的研究构想")}</div></article>`).join("")}
  ${sub.length?"":'<div class="tiny" style="text-align:center;padding:17px 0">这一栏暂时为空</div>'}</section>`;
 }).join("")}</div>`;
}
function fields(){
 return `${header("FLEXIBLE FIELD STUDIO","模板与条目","",btn("＋ 新建条目","new-field","","small"))}

  ${templatePanel()}
 <section class="panel"><h2>条目库</h2><div class="subtitle">${D.db.fields.length} 个条目</div>
  ${D.db.fields.some(f=>!f.archived)?`<div class="item-list">${D.db.fields.filter(f=>!f.archived).map(f=>`<div class="unit-row"><span class="paper-symbol">◫</span>
   <div class="unit-row-name">${v(f.name)}${f.archived?" · 已归档":""}<div class="unit-row-child">${v({text:"短文本",textarea:"长文本",number:"数字",date:"日期",select:"单选"}[f.type]||f.type)}</div></div>
   ${rd092More("更多",btn("编辑","edit-field",`data-id="${v(f.id)}"`,"small")+
   btn("上移","move-field-up",`data-id="${v(f.id)}"`,"small")+btn("下移","move-field-down",`data-id="${v(f.id)}"`,"small")+
   btn("归档","delete-field",`data-id="${v(f.id)}"`,"small"))}</div>`).join("")}</div>`:
   `<div class="fields-empty">
      <div class="empty-symbol">＋</div>
      <h3>从你的第一个条目开始</h3>
      <p>当前没有自定义条目，这完全正常。需要记录新的研究信息时再创建即可。名称、类型和选项都由你自己设置。</p>
      ${btn("＋ 新建条目","new-field",'',"primary")}
      <div class="tiny" style="margin-top:12px">创建后，在模板编辑器中将条目加入所需模板，即可填写。</div>
    </div>`}</section>
 ${D.db.fields.some(f=>f.archived)?rd10Fold("已归档条目（"+D.db.fields.filter(f=>f.archived).length+"）",D.db.fields.filter(f=>f.archived).map(f=>`<div class="unit-row"><div class="unit-row-name">${v(f.name)}</div>${rd092More("更多",btn("编辑","edit-field",`data-id="${v(f.id)}"`,"small")+btn("上移","move-field-up",`data-id="${v(f.id)}"`,"small")+btn("下移","move-field-down",`data-id="${v(f.id)}"`,"small")+btn("恢复","restore-field",`data-id="${v(f.id)}"`,"small"))}</div>`).join(""),false,"rd10-archived-fields"):""}`;
}

function data(){
 D.exportSelection=D.exportSelection||new Set();
 const scopes=[['all','全部已保存的研究笔记'],
   ['manual','自选文献（手动挑选要导出的笔记）'],
   ...D.db.projects.filter(p=>!p.archived).map(p=>['project:'+p.id,'论文项目：'+p.name]),
   ...D.collections.map(c=>['collection:'+c.id,'Zotero 文件夹：'+c.name])];
 const have=savedRows().length;
 const picked=D.exportSelection.size;
 const formats=[["xlsx","Excel · 原工作台版式 (.xlsx)","保留原七页工作表、公式及精读笔记。"],["csv-list","CSV · 文献清单","一篇文献一行。"],["csv-notes","CSV · 精读笔记","导出纵向精读记录。"]];
 const format=formats.find(f=>f[0]===D.exportFormat)||formats[0];
 return `${header('EXCEL · RESEARCH WORKSPACE','导出研究资料',
  '')}
  <section class="panel rd10-export-form">
  <div class="rd-export-select"><label for="export-scope">选择需要导出的研究资料</label>
   <select id="export-scope" class="select">${scopes.map(([id,name])=>
      `<option value="${v(id)}" ${id===D.exportScope?'selected':''}>${v(name)}</option>`).join('')}</select>
  </div>
  <div class="rd-manual-strip" ${D.exportScope==='manual'?'':'style="display:none"'}>
   <div><strong>自选文献导出</strong>
    <p class="tiny">从已有笔记中勾选单篇或多篇文献；Excel 与 CSV 都会只导出勾选的内容。当前已选 <strong id="manual-count">${picked}</strong> 篇。</p></div>
   ${btn('挑选文献…','pick-export-papers','','primary')}
  </div>
  <div class="rd-export-select"><label for="rd10-export-format">文件格式</label>
   <select id="rd10-export-format" class="select">${formats.map(([id,label])=>`<option value="${id}" ${id===format[0]?"selected":""}>${v(label)}</option>`).join("")}</select>
   <p class="tiny">${v(format[2])}</p>
  </div><div class="rd10-export-submit">${btn("导出研究资料","export-styled",`data-format="${format[0]==="xlsx"?"xlsx":"csv"}" data-sheet="${format[0]==="csv-list"?"list":"notes"}"`,"primary")}</div>
  </section>
  ${rd10Fold("Excel 工作簿结构与说明",`  <section class="rd-export-hero">
    <span class="rd-export-icon">▤</span><div><strong>与原 Excel 工作台相同的七页设计</strong>
     <p>00 阅读工作台 · 01 文献清单 · 02 精读笔记 · 03 来源核验 · 04 检索日志 · 05 选题线索 · 06 使用说明</p>
     <div class="tiny">当前有 ${have} 篇包含笔记的文献；不会导出无关的 Zotero 条目。</div></div>
  </section>
`,false,"rd10-export-workbook")}
  ${rd10Fold("数据备份与恢复",`<p class="tiny">用于迁移电脑及恢复完整研究数据。</p><div class="export-actions">${btn("导出完整备份","backup")}${btn("从备份恢复","restore")}</div>`,false,"rd10-export-backup")}
  <section class="rd-export-status"><h3>最近一次导出</h3>
  ${D.exportPath?`<p class="rd-export-success">✓ 已保存到你选择的文件夹</p>
   <div class="export-path">${v(D.exportPath)}</div><p>${v(D.exportMessage||'')}</p>
   ${btn('在文件管理器中定位','reveal-export')}`:
   `<p>导出成功后，这里会显示实际文件路径和文件大小，便于确认文件位置。</p>`}
  </section>
  <div class="callout-light" style="margin-top:14px">
   Zotero 收藏夹和电脑磁盘文件夹不是同一个概念。选择导出范围后，保存对话框才会让你选择电脑上的目标文件夹。
  </div>
  ${rd10Fold("导入已有表格（兼容）",`  <div class="rd-import-strip"><div><strong>导入已有表格（兼容）</strong>
    <p>可按题名或 DOI 匹配旧版文献清单，并补充阅读状态等信息。若要完整恢复多级章节和小节笔记，请使用 JSON 完整备份。</p></div>
    <div>${btn('导入 Excel','import','data-format="xlsx"')}${btn('导入 CSV','import','data-format="csv"')}</div>
  </div>
`,false,"rd10-import")}
  <div class="rd-manage-hint">回收站、自动备份等维护功能已移至 <button class="link" data-view="settings">设置</button> 页。</div>`;
}
// v0.6: manual paper picking for scoped exports. Shows every paper that has
// saved notes; toggling checkboxes updates D.exportSelection live.
function manualExportPicker(){
 const allNotes=savedRows();
 if(!allNotes.length)return toast("还没有任何已保存的笔记，无法挑选文献");
 D.exportSelection=D.exportSelection||new Set();
 const rows=allNotes.map(r=>{
   const p=D.items.find(x=>RDCore.ref(x)===r.key);
   return `<label class="checkbox-pill ${D.exportSelection.has(r.key)?'checked':''} export-pick-row">
     <input type="checkbox" data-export-pick="${v(r.key)}" ${D.exportSelection.has(r.key)?'checked':''}/>
     <span class="export-pick-text"><strong>${v(p?.title||'[Zotero 中已移除] '+r.key)}</strong>
     <small>${v(p?.authors||'')} ${v(p?.year||'')} · ${r.sections.length?'含章节笔记':'阅读笔记'}</small></span>
   </label>`;
 }).join("");
 const body=`<div class="callout-light" style="margin-bottom:12px">共 ${allNotes.length} 篇有笔记的文献；Excel 与 CSV 导出都会只包含勾选的文献。可单选或多选。</div>
  <div class="tags-options export-pick-list">${rows}</div>`;
 modal("挑选要导出的文献","EXPORT SCOPE",body,
   `${btn("全选","pick-export-all")}${btn("清空","pick-export-none")}${btn("完成","close-modal","","primary")}`);
}
function exportPickChange(input){
 const key=input.dataset.exportPick;
 D.exportSelection=D.exportSelection||new Set();
 if(input.checked)D.exportSelection.add(key);else D.exportSelection.delete(key);
 input.closest(".checkbox-pill")?.classList.toggle("checked",input.checked);
 const counter=$("#manual-count");if(counter)counter.textContent=String(D.exportSelection.size);
}
// ── v0.7: reader excerpt pipeline (UI side) ────────────────────────────────
// bootstrap.js collects the PDF selection and calls rdInsertExcerpt() on this
// window (or parks the payload in rdPendingExcerpt when the window opens).
// Classification targets are built ONLY from user-created structures: the
// neutral analysis fields, the user's custom fields, and the user's sections.
function sectionsForPaper(key){
 const ids=new Set();
 for(const [sid,refs] of Object.entries(D.db.sectionPapers||{}))if((refs||[]).includes(key))ids.add(sid);
 for(const k of Object.keys(D.db.sectionNotes||{})){
   const i=k.indexOf("|");if(i>0&&k.slice(i+1)===key)ids.add(k.slice(0,i));
 }
 for(const [pid,refs] of Object.entries(D.db.projectPapers||{})){
   if(!(refs||[]).includes(key))continue;
   for(const s of D.db.sections.filter(x=>x.projectId===pid))ids.add(s.id);
 }
 return [...ids].map(id=>D.db.sections.find(s=>s.id===id)).filter(Boolean)
   .sort((a,b)=>RDCore.sectionPath(D.db,a.id).localeCompare(RDCore.sectionPath(D.db,b.id),"zh-CN"));
}

function excerptTargets(key){
 const n=rd14NoteForEdit(key);
 return [["excerpt","仅摘录（稍后可在笔记页归类）"],
   ...rd14ActiveEntries(n).map(f=>[f.id,"模板条目 · "+f.name]),
   ...sectionsForPaper(key).map(s=>["section:"+s.id,"小节笔记 · "+(RDCore.sectionPath(D.db,s.id)||s.name)])];
}

function excerptClassifier({key,text,page="",source="reader",excerptId="",comment=""}){
 const paper=D.items.find(x=>RDCore.ref(x)===key);
 const body=`<form id="excerpt-form" data-key="${v(key)}" data-excerpt="${v(excerptId)}" data-source="${v(source)}">
  <div class="field"><label>摘录原文（可修剪）</label><textarea class="textarea" name="text" rows="5">${v(text)}</textarea></div>
  <div class="field-row">
   <div class="field"><label>页码（可修改）</label><input class="input" name="page" value="${v(page)}" placeholder="如 12"/></div>
   <div class="field"><label>我的批注（可留空）</label><input class="input" name="comment" value="${v(comment)}" placeholder="一句话说明它为什么重要"/></div>
  </div>
  <div class="field"><label>归类到</label><select class="select" name="target" style="width:100%">
   ${excerptTargets(key).map(([a,b])=>`<option value="${v(a)}">${v(b)}</option>`).join("")}</select></div>
  ${paper?`<div class="tiny" style="margin-top:8px">目标文献：${v(paper.title)}</div>`:""}
 </form>`;
 modal(excerptId?"摘录归类":"插入摘录到智研","READER EXCERPT",body,
   `${btn("取消","close-modal")}${btn("保存摘录","save-excerpt","","primary")}`);
}
async function saveExcerpt(){
 const form=$("#excerpt-form");if(!form)return;
 const text=form.elements.namedItem("text").value.trim();
 if(!text)return toast("摘录原文为空");
 const key=form.dataset.key,excerptId=form.dataset.excerpt;
  const oldExcerpt=D.db.notes[key]?.excerpts?.find(e=>e.id===excerptId);
  const excerpt={...(oldExcerpt||{}),reclassifying:!!excerptId,id:excerptId||RDCore.uid(),text,page:form.elements.namedItem("page").value.trim(),
   comment:form.elements.namedItem("comment").value.trim(),
   source:form.dataset.source||"reader",at:RDCore.formatTime()};
 const sel=form.elements.namedItem("target").value;
 const target=sel==="excerpt"?{type:"excerpt"}:
   sel.startsWith("analysis:")?{type:"analysis",field:sel.slice(9)}:
   sel.startsWith("custom:")?{type:"custom",field:sel.slice(7)}:
   sel.startsWith("section:")?{type:"section",section:sel.slice(8)}:null;
 if(!target)return toast("请选择一个归类目标");
 RDCore.applyExcerpt(D.db,key,excerpt,target);
 await persist();
 try{const ep=D.items.find(x=>RDCore.ref(x)===key);RDCore.updateIndexForKey(D.db,key,ep);}catch(_){}
 $("#modal-root").replaceChildren();
 if(["home","library","notes","workspace"].includes(D.view))render();
 toast("摘录已保存");
 await rdDeliverQueuedExcerpt();
}
// The window-global bridge is intentionally NOT the unguarded UI function:
// calls made during startup or during another excerpt must be queued.
function rdAcceptExcerpt(itemID,text,page){
 const queue=Array.isArray(window.rdPendingExcerpts)?
   window.rdPendingExcerpts:(window.rdPendingExcerpts=[]);
 queue.push({itemID,text:String(text||""),page:String(page||""),at:Date.now()});
 if(rdReady)return rdDeliverQueuedExcerpt();
}
async function rdDeliverQueuedExcerpt(){
 if(!rdReady||rd18Busy||rd17Busy||$("#rd18-link-form")||$("#rd17-raw")||$("#rd17-rows")||rdOpeningExcerpt||$("#excerpt-form")||$("#rd-matrix-cell-editor")||matrixSummaryDirty())return;
 const queue=window.rdPendingExcerpts;
 if(!Array.isArray(queue)||!queue.length)return;
 const pending=queue.shift();
 rdOpeningExcerpt=true;
 try{
   // Preserve unfinished paper/section edits before changing the modal.
   if($("#paper-form"))await savePaper();
   if(D.inlineEdit){D.inlineEdit="";render();}
   if($("#section-note-form"))await saveSectionNote();
   await rdInsertExcerpt(pending.itemID,pending.text,pending.page);
 }catch(e){
   rdDebug("queued excerpt",e);
   toast("打开待处理摘录失败："+e.message);
 }finally{
   rdOpeningExcerpt=false;
   // An unresolved item must not block following queued selections.
   if(!$("#excerpt-form")&&queue.length)await rdDeliverQueuedExcerpt();
 }
}
// Exposed immediately at script evaluation, even before the load event.
/* 独立版不集成 PDF 阅读器：摘录改为手动录入（见 add-excerpt 动作）。 */
async function rdInsertExcerpt(){
 toast("独立版不支持从 PDF 阅读器摘录，请在笔记页点击「添加摘录」手动录入。");
}
async function deleteExcerpt(key,excerptId){
 const n=D.db.notes[key];if(!n)return;
 const list=n.excerpts||[],idx=list.findIndex(x=>x.id===excerptId);if(idx<0)return;
 const removed=RDCore.clone(list[idx]);
 const draft=RDCore.normalizeNote(n);draft.excerpts=draft.excerpts.filter(x=>x.id!==excerptId);
 RDCore.updateNote(D.db,key,draft);
 await persist();
 try{RDCore.updateIndexForKey(D.db,key,D.items.find(p=>RDCore.ref(p)===key));}catch(e){rdDebug("delete excerpt index",e);}
 render();
 toast("摘录已删除",{action:{label:"撤销",run:async()=>{
   const cur=D.db.notes[key];if(!cur){toast("请先恢复原文献笔记");return false;}
   const d=RDCore.normalizeNote(cur);if(d.excerpts.some(x=>x.id===removed.id)){toast("该摘录已存在");return false;}
   d.excerpts.splice(Math.min(idx,d.excerpts.length),0,removed);
   RDCore.updateNote(D.db,key,d);await persist();
   try{RDCore.updateIndexForKey(D.db,key,D.items.find(p=>RDCore.ref(p)===key));}catch(e){rdDebug("restore excerpt index",e);}
   render();toast("已恢复摘录");
 }}});
}
/* Zotero 批注导入已随 PDF 功能一并移除。 */
function trashPanel(){
 const trash=D.db.trash||[];
 const label={project:"论文项目",sections:"章节/小节",categories:"分类",projects:"研究项目",chapters:"章节",note:"文献笔记",template:"笔记模板",matrix:"文献矩阵",matrixSummary:"矩阵比较结论",sectionLink:"章节关联"};
 const rows=trash.map(t=>`<div class="trash-row">
   <span class="trash-icon">${t.kind==="project"?"▣":t.kind==="note"?"✎":"☷"}</span>
   <span class="trash-name"><strong>${v(t.name)}</strong>
     <small>${v(label[t.kind]||t.kind)} · ${v(String(t.at||"").slice(0,16).replace("T"," "))} 移入</small></span>
   ${btn("还原","restore-trash",`data-id="${v(t.id)}"`,"small")}
   ${rd092More("更多",btn("彻底删除","purge-trash",`data-id="${v(t.id)}"`,"danger small"))}
 </div>`).join("");
 return rd10Fold("回收站（"+trash.length+" 项）",`
   <p>项目、章节、分类及已解除的章节关联会先进入这里，可随时还原；解除关联不影响通用笔记或 Zotero 文献。</p>
   ${rows?`<div class="trash-list">${rows}</div>`:"<p class='tiny'>回收站为空。</p>"}
 `,false,"rd10-trash");
}
function backupPanel(){
 const backups=D.db.backups||[];
 return `<section class="rd-export-status" style="margin-top:14px">
   <h3>数据备份</h3>
   <p>每次保存都会自动创建一份带版本标记的时间点备份（保留最近 12 份）。也可手动备份或从这里恢复。</p>
   <div class="export-actions">
     ${btn("立即创建备份","backup-now","","small")}
     ${rd092More("更多",btn("导出 JSON 完整备份","backup","","small")+btn("从文件恢复","restore","","small"))}
   </div>
   ${backups.length?`<p class="tiny">最近记录：${v(backups.slice(-3).map(b=>String(b.at||"").slice(0,16).replace("T"," ")).join("、"))}</p>`:""}
 </section>`;
}
// v0.6: dedicated settings page. Maintenance features (trash, backups, about)
// live here instead of the export page, so exporting stays a single purpose.

function rdFieldControl(f,value="",attribute="data-custom",id=f.id){
 const val=String(value??"");
 const attr=`${attribute}="${v(id)}"`;
 if(f.type==="textarea")return `<textarea class="textarea" ${attr} rows="4">${v(val)}</textarea>`;
 if(f.type==="select"){
   const options=[...new Set([...(f.options||[]),...(val?[val]:[])])];
   return `<select class="select" style="width:100%" ${attr}><option value="">不设置</option>
    ${options.map(o=>`<option value="${v(o)}" ${o===val?"selected":""}>${v(o)}</option>`).join("")}</select>`;
 }
 const type=f.type==="number"&&(!val||Number.isFinite(Number(val)))?"number":
   f.type==="date"&&(!val||/^\d{4}-\d{2}-\d{2}$/.test(val))?"date":"text";
 return `<input class="input" ${attr} type="${type}" ${type==="number"?'step="any"':""} value="${v(val)}"/>`;
}

function rd14EntryCatalog(db=D.db,archived=false){
 return [
  ...RDCore.ANALYSIS_FIELDS.map(([key,name])=>({id:"analysis:"+key,key,name,type:"textarea",kind:"analysis",archived:key.startsWith("legacy")})),
  ...(db.fields||[]).map(f=>({...f,id:"custom:"+f.id,key:f.id,kind:"custom"}))
 ].filter(f=>archived||!f.archived);
}
function rd14TemplateIds(t){
 return [...new Set(Array.isArray(t?.entryIds)?t.entryIds:(t?.fieldIds||[]).map(id=>"custom:"+id))];
}
function rd14SetEntries(t,ids){
 t.entryIds=[...new Set(ids)];t.fieldIds=t.entryIds.filter(id=>id.startsWith("custom:")).map(id=>id.slice(7));return t;
}
function rd14NamedEntry(db,name){
 let f=(db.fields||[]).find(f=>f.name===name&&!f.archived);
 if(!f){f={id:RDCore.uid(),name,type:"textarea",options:[],templateOnly:true};db.fields.push(f);}
 return "custom:"+f.id;
}
function rd14MigrateTemplates(db){
 db.settings=db.settings||{};db.templates=db.templates||[];db.fields=db.fields||[];
 if(db.settings.rd14TemplatesUnified)return false;
 // Keep existing templates, IDs, field order, note references and matrices.
 for(const t of db.templates)rd14SetEntries(t,rd14TemplateIds(t));
 const add=(id,name,ids)=>{
   if(db.templates.some(t=>t.id===id)||db.trash?.some(t=>t.kind==="template"&&t.record?.id===id))return;
   const same=db.templates.find(t=>t.name===name&&JSON.stringify(rd14TemplateIds(t))===JSON.stringify(ids));
   if(same)return;
   let title=name,n=2;
   while(db.templates.some(t=>t.name===title))title=name+"（"+n++ +"）";
   db.templates.push(rd14SetEntries({id,name:title},ids));
 };
 const general=RDCore.ANALYSIS_FIELDS.filter(([k])=>!k.startsWith("legacy")).map(([k])=>"analysis:"+k);
 add("rd14-general","通用文献分析",general);
 let i=0;
 for(const [name,names] of Object.entries(rdPresets)){
   // Reuse earlier same-name templates with the same fields.
   i++;
   if(!db.templates.some(t=>t.name===name))add("rd14-discipline-"+i,name,[...new Set(names.map(n=>rd14NamedEntry(db,n)))]);
 }
 for(const p of db.presets||[]){
   if(!p?.id||!p.name)continue;
   add("rd14-former-preset-"+p.id,p.name,[...new Set((p.fields||[]).filter(x=>typeof x==="string"&&x.trim()).map(n=>rd14NamedEntry(db,n.trim())))]);
 }
 // The former presets are retained in the stored backup-compatible data,
 // but are no longer a separate UI entity. The marker prevents resurrection
 // of deleted templates or overwriting user edits at later startup.
 db.settings.rd14TemplatesUnified=true;
 if(!db.templates.some(t=>t.id===db.settings.defaultTemplateId))db.settings.defaultTemplateId="";
 return true;
}
function rd14DefaultTemplate(){
 return (D.db.templates||[]).find(t=>t.id===D.db.settings?.defaultTemplateId);
}
function rd14NoteForEdit(key){
 const n=RDCore.normalizeNote(D.db.notes[key]);
 if(!D.db.notes[key])n.templateId=rd14DefaultTemplate()?.id||"";
 return n;
}
function rd14ActiveEntries(n){
 const t=D.db.templates.find(t=>t.id===n.templateId);
 const map=new Map(rd14EntryCatalog().map(f=>[f.id,f]));
 return rd14TemplateIds(t).map(id=>map.get(id)).filter(Boolean);
}
function rd14EntryValue(n,f){return (f.kind==="analysis"?n.analysis:n.custom)?.[f.key]??"";}
function rd14HistoricalEntries(n){
 const current=new Set(rd14ActiveEntries(n).map(f=>f.id));
 return rd14EntryCatalog(D.db,true).filter(f=>!current.has(f.id)&&String(rd14EntryValue(n,f)).trim());
}
function rd14RenderHistory(n){
 const entries=rd14HistoricalEntries(n);
 if(!entries.length)return "";
 return rd10Fold("其他已记录条目（"+entries.length+" 项）",
 `<p class="tiny">这些内容不属于当前模板，仍保留在原字段、搜索、矩阵与导出中。切换至包含该条目的模板即可继续编辑；归档条目可先在条目库恢复。</p>`+
 entries.map(f=>`<div class="rd-note-analysis"><h3>${v(f.name)}${f.archived?"（已归档或旧版）":""}</h3>${rdMdBlock(String(rd14EntryValue(n,f)))}</div>`).join(""),false,"rd14-historical-fields");
}
function rd14NoteFields(n){
 const t=D.db.templates.find(t=>t.id===n.templateId),entries=rd14ActiveEntries(n);
 return `<section class="rd14-note-template">
 <div class="rd14-template-select">${rdTemplateSelect(n)}</div>
 <details class="note-optional rd10-fold" id="rd14-template-fields" open>
 <summary>${v(t?.name||"模板分析条目")}（${entries.length} 项）</summary>
 <div class="note-optional-content">${entries.map(f=>`<div class="field"><label>${v(f.name)}</label>${rdFieldControl(f,rd14EntryValue(n,f),f.kind==="analysis"?"data-analysis":"data-custom",f.key)}</div>`).join("")||
 '<p class="tiny">请选择一个笔记模板，或在「模板与条目」中创建模板并添加条目。</p>'}</div></details>
 ${rd14RenderHistory(n)}</section>`;
}


function rdTemplateSelect(n){
 const options=[["","不使用模板"],...(D.db.templates||[]).map(t=>[t.id,t.name+(t.id===rd14DefaultTemplate()?.id?" · 默认":"")])];
 if(n.templateId&&!options.some(([id])=>id===n.templateId))options.push([n.templateId,"已移除模板（可在回收站恢复）"]);
 return select("笔记模板","templateId",options,n.templateId||"");
}

function inlineNoteEditor(r){
 const p=D.items.find(x=>RDCore.ref(x)===r.key),n=rd14NoteForEdit(r.key),meta=p||n.metadata||{};
 return `<div class="rd-paper-detail rd-inline-editor">
  <div class="rd-note-headline"><span class="rd-note-eyebrow">INLINE NOTES / 直接编辑</span>
  <h2>${v(meta.title||r.key)}</h2><p class="tiny">${v(meta.authors||"")} · ${v(meta.year||"")}</p>
  <div class="rd-note-commands">${btn("完成编辑","finish-inline","","primary")}${rd092More("更多",btn("手动保存","save-paper","","small"))}
  <span id="edit-feedback" class="tiny">输入后自动保存 · Ctrl/⌘+S</span></div></div>
  <form id="paper-form" data-key="${v(r.key)}">
   <fieldset><legend>自由笔记</legend>${textarea("我的阅读记录","freeText",n.freeText,"支持 Markdown：**粗体**、*斜体*、- 列表、> 引用、`代码`、[链接](https://…)；阅读页会渲染显示")}</fieldset>
   <details class="note-optional rd10-fold" id="rd10-reading-info"><summary>阅读信息</summary><div class="note-optional-content"><div class="field-row">
   ${select("阅读状态","status",[["","不设置"],["待读","待读"],["阅读中","阅读中"],["已精读","已精读"]],n.status)}
   ${select("阅读优先级","priority",[["","不设置"],["普通","普通"],["重点","重点"],["必读","必读"]],n.priority)}</div>
   ${input("个人标签","tags",n.tags,"多个标签可用逗号分隔")}</div></details>
   ${rd14NoteFields(n)}
  </form></div>`;
}
function noteHistory(key){
 const n=D.db.notes[key];if(!n)return toast("暂无笔记历史");
 const rows=(n.history||[]).map(h=>`<div class="unit-row"><div class="unit-row-name">
  <strong>${v(String(h.at||"").replace("T"," ").slice(0,19))}</strong><div class="unit-row-child">${v(short(h.note?.freeText||Object.values(h.note?.analysis||{}).filter(Boolean).join(" · ")||"结构化笔记版本",160))}</div></div>
  ${btn("查看并恢复","preview-history",`data-key="${v(key)}" data-id="${v(h.id)}"`,"small")}</div>`).join("");
 modal("笔记历史版本","NOTE HISTORY",`<p class="tiny">保存最近 20 个已修改版本。恢复会将当前内容也保留为历史版本。</p>${rows||'<p>暂无历史版本。</p>'}`);
}
function previewHistory(key,id){
 const entry=D.db.notes[key]?.history?.find(h=>h.id===id);if(!entry)return;
 const n=entry.note||{};
 modal("恢复版本预览","NOTE HISTORY",`<p class="tiny">${v(entry.at||"")}</p>
  ${n.freeText?.trim()?rdMdBlock(n.freeText):'<div class="rd-note-paragraph">（自由笔记为空）</div>'}
  ${RDCore.ANALYSIS_FIELDS.filter(([k])=>n.analysis?.[k]).map(([k,label])=>`<h3>${v(label)}</h3>${rdMdBlock(n.analysis[k])}`).join("")}
  ${Object.entries(n.custom||{}).filter(([k,val])=>val).map(([k,val])=>`<h3>${v(D.db.fields.find(f=>f.id===k)?.name||k)}</h3>${rdMdBlock(val)}`).join("")}
  <p class="tiny">该版本含 ${(n.excerpts||[]).length} 条摘录；恢复将替换整份通用笔记，但不会影响章节笔记。</p>`,
  `${btn("返回版本列表","note-history",`data-key="${v(key)}"`)}${btn("恢复此版本","restore-history",`data-key="${v(key)}" data-id="${v(id)}"`,"primary")}`);
}
const rdPresets={
 "经济学":["理论机制","核心解释变量","被解释变量","变量测度","数据来源","计量模型","内生性处理","稳健性检验"],
 "金融学":["资产类别","风险因子","资产定价模型","数据来源","变量测度","金融机制","稳健性检验"],
 "财政学":["政策背景","财政制度","财政工具","政策冲击","识别策略","政策效应","政策启示"],
 "人工智能":["研究任务","模型架构","数据集","训练方法","loss","评价指标","基线模型","消融实验","代码仓库"],
 "信息系统（IS）":["核心构念","理论框架","研究假设","测量方法","研究设计","理论贡献","实践启示"],
 "计算机科学（CS）":["算法设计","系统架构","时间复杂度","空间复杂度","实验环境","评价指标","代码仓库"]
};

function templatePanel(){
 const def=rd14DefaultTemplate();
 const catalog=new Map(rd14EntryCatalog().map(f=>[f.id,f]));
 return `<section class="panel"><div class="block-top"><div><h2>笔记模板</h2>
 <p class="tiny">每个模板决定文献阅读卡片显示的分析条目及顺序。默认模板由你指定。</p></div>
 ${btn("＋ 新建模板","new-template","","primary")}</div>
 <div class="rd14-default-line"><span>默认模板：<strong>${v(def?.name||"未设置")}</strong></span>
 ${def?btn("取消默认","clear-default-template","","small"):"<span class='tiny'>新建文献阅读卡片时可自行选择模板</span>"}</div>
 ${(D.db.templates||[]).map(t=>{
  const names=rd14TemplateIds(t).map(id=>catalog.get(id)?.name).filter(Boolean);
  return `<div class="unit-row"><div class="unit-row-name"><strong>${v(t.name)}</strong>${def?.id===t.id?' <span class="pill rd14-default-pill">默认</span>':""}
  <div class="unit-row-child">${names.length+" 个条目"+(names.length?" · "+v(names.join(" · ")):"")}</div></div>
  ${rd092More("更多",btn("编辑","edit-template",`data-id="${v(t.id)}"`,"small")+
  (def?.id===t.id?btn("取消默认","clear-default-template","","small"):btn("设为默认","set-default-template",`data-id="${v(t.id)}"`,"small"))+
  btn("复制","copy-template",`data-id="${v(t.id)}"`,"small")+btn("删除","delete-template",`data-id="${v(t.id)}"`,"danger small"))}</div>`;
 }).join("")||'<p class="tiny">还没有模板，请新建一个。</p>'}</section>`;
}


function templateEditor(id=""){
 const t=D.db.templates.find(t=>t.id===id);
 const ids=rd14TemplateIds(t);
 const catalog=rd14EntryCatalog(D.db,true);
 const map=new Map(catalog.map(f=>[f.id,f]));
 const options=catalog.filter(f=>!f.archived).map(f=>`<option value="${v(f.id)}">${v(f.name+(f.kind==="analysis"?"（原通用条目）":""))}</option>`).join("");
 modal(t?"编辑笔记模板":"新建笔记模板","NOTE TEMPLATES",`<form id="rd-template-form" data-id="${v(id)}">
 ${input("模板名称","name",t?.name||"")}
 <p class="tiny">所选条目从上到下即为阅读卡片中的顺序。移出条目仅改变模板，不删除原笔记数据。</p>
 <div id="rd14-template-entries">${ids.map(id=>rd14TemplateEntryRow(map.get(id)||{id,name:"已移除条目："+id,archived:true})).join("")}</div>
 <div class="rd14-add-entry"><select class="select" id="rd14-entry-picker" aria-label="添加已有条目"><option value="">选择已有条目…</option>${options}</select>
 ${btn("添加","template-add-entry","","small")}</div>
 ${textarea("新增条目（每行一个，按顺序追加）","newFields","","新增的同名自定义条目将复用原字段；新条目为长文本。")}
 <p class="tiny">可在下方条目库管理字段类型、名称和选项；同一条目可供多个模板共享。</p></form>`,
 `${btn("取消","close-modal")}${btn("保存模板","save-template","","primary")}`);
}
function rd14TemplateEntryRow(f){
 return `<div class="rd14-entry-row" data-rd14-entry="${v(f.id)}"><span class="rd14-entry-name">${v(f.name)}${f.archived?"（已归档或旧版）":""}</span>
 <div class="rd14-entry-actions">${btn("↑","template-entry-up",'title="上移条目"',"small")}${btn("↓","template-entry-down",'title="下移条目"',"small")}${btn("移出","template-entry-remove","","small")}</div></div>`;
}
function rd14AddExistingEntry(){
 const pick=$("#rd14-entry-picker"),list=$("#rd14-template-entries");
 if(!pick||!list||!pick.value)return;
 const id=pick.value;
 if(Array.from(list.children).some(el=>el.dataset.rd14Entry===id)){toast("该条目已在当前模板中");return;}
 const f=rd14EntryCatalog().find(x=>x.id===id);if(!f)return;
 const node=document.createElementNS(HTML_NS,"div");mountHTML(node,rd14TemplateEntryRow(f));list.appendChild(node.firstElementChild);
 pick.value="";
}


async function saveTemplate(){
 const form=$("#rd-template-form");if(!form)return;
 const name=form.elements.namedItem("name").value.trim();
 if(!name)return toast("请输入模板名称");
 const old=D.db.templates.find(t=>t.id===form.dataset.id);
 if(D.db.templates.some(t=>t.id!==old?.id&&t.name===name))return toast("同名模板已存在，请使用其他名称");
 const ids=[...form.querySelectorAll("[data-rd14-entry]")].map(el=>el.dataset.rd14Entry);
 for(const label of [...new Set(form.elements.namedItem("newFields").value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean))]){
   const id=rd14NamedEntry(D.db,label);
   if(!ids.includes(id))ids.push(id);
 }
 if(old){old.name=name;rd14SetEntries(old,ids);}
 else D.db.templates.push(rd14SetEntries({id:RDCore.uid(),name},ids));
 await persist();$("#modal-root").replaceChildren();render();toast("模板已保存");
}

function selectedMatrix(){
 D.db.matrices=D.db.matrices||[];
 return D.db.matrices.find(m=>m.id===D.selectedMatrix)||D.db.matrices[0];
}
const rd090Ops=[["contains","包含"],["not-contains","不包含"],["eq","等于"],["ne","不等于"],["gte","大于等于（数字）"],["lte","小于等于（数字）"],["empty","为空"],["filled","不为空"]];
const rd090Scopes=[["saved","智研已整理文献"],["folder","Zotero 文件夹"],["project","论文项目"],["section","论文章节"],["manual","手动选择"],["all","Zotero 全部文献"]];
const rd090State=()=>({page:1,size:30,select:false,anchor:null,end:null});
let rd090=rd090State(), rd090History=new Map(), rd090Pending=null,rd090Resize=null;
function matrixResult(m=selectedMatrix()){
 const sort=m.sort||"";
 const field=sort.includes("|")?sort.split("|")[1]:"";
 const active=field&&!RDCore.matrixFields(D.db).some(f=>f.id===field&&(m.fieldIds||[]).includes(field))?"":sort;
 const result=RDCore.matrixRows(D.db,D.items,m,D.matrixQuery||"",active,D.collections),catalog=rd15Catalog();
 const labels=rd19FieldDisplays(result.fields.map(f=>f.id),catalog);
 result.fields=result.fields.map(f=>({...f,rd19Display:labels.get(f.id)}));
 return result;
}
function matrixPage(m=selectedMatrix(),result=matrixResult(m)){
 const pages=Math.max(1,Math.ceil(result.rows.length/rd090.size));
 rd090.page=Math.max(1,Math.min(pages,rd090.page));
 return {...result,rows:result.rows.slice((rd090.page-1)*rd090.size,rd090.page*rd090.size),pages};
}
function matrixGridNow(m=selectedMatrix()){return RDCore.matrixGrid(matrixPage(m),!!m.transpose);}
function matrixSelection(){
 return RDCore.matrixRange(matrixGridNow(),rd090.anchor,rd090.end||rd090.anchor);
}
function matrixHistory(m=selectedMatrix()){
 if(!rd090History.has(m.id))rd090History.set(m.id,{undo:[],redo:[]});
 return rd090History.get(m.id);
}
// v0.9.6.4: 撤销/重做栈持久化。内存里的 rd090History 是运行时数据源；
// persist() 在栈变化后把它（裁剪后）写进 D.db.matrixHistory，启动或恢复备份时再读回。
let rdMatrixHistoryDirty=false;
function rdPackMatrixHistory(){
 D.db.matrixHistory=RDCore.packMatrixHistory(Object.fromEntries(rd090History),(D.db.matrices||[]).map(m=>m.id));
}
function rdHydrateMatrixHistory(){
 rd090History.clear();rdMatrixHistoryDirty=false;
 for(const [id,h] of Object.entries(D.db.matrixHistory||{}))
  rd090History.set(id,{undo:[...(h.undo||[])],redo:[...(h.redo||[])]});
}
function resetMatrixUI(){rd090=rd090State();rd090Pending=null;}
function selectMatrix(id){
 if($("#rd-matrix-cell-editor"))return toast("请先保存或取消正在编辑的单元格");
 D.selectedMatrix=id;resetMatrixUI();
 D.matrixQuery=selectedMatrix()?.query||"";render();
}
function matrixSelected(r,c){
 if(!rd090.anchor)return false;
 const end=rd090.end||rd090.anchor;
 return r>=Math.min(rd090.anchor.r,end.r)&&r<=Math.max(rd090.anchor.r,end.r)&&c>=Math.min(rd090.anchor.c,end.c)&&c<=Math.max(rd090.anchor.c,end.c);
}
function matrixSelectionLabel(){
 const a=rd090.anchor,b=rd090.end||a;
 return a?`${Math.abs(a.r-b.r)+1} 行 × ${Math.abs(a.c-b.c)+1} 列`:"未选择";
}
function matrixPaintSelection(){
 all(".rd090-data-cell").forEach(td=>td.classList.toggle("rd090-selected",matrixSelected(Number(td.dataset.r),Number(td.dataset.c))));
 const label=$("#rd090-selection-count");if(label)label.textContent=matrixSelectionLabel();
}
function matrixChooseCell(t,extend){
 const cell=t.closest(".rd090-data-cell");if(!cell)return;
 const pos={r:Number(cell.dataset.r),c:Number(cell.dataset.c)};
 if(!extend||!rd090.anchor)rd090.anchor=pos;
 rd090.end=pos;matrixPaintSelection();
}
function matrixRefresh(clear=true){
 if(clear){rd090.anchor=null;rd090.end=null;}
 const target=$("#rd-matrix-table");if(!target)return;
 const old=target.querySelector(".rd080-matrix-scroll"),left=old?.scrollLeft||0,top=old?.scrollTop||0;
 patchHTML(target,matrixTable(selectedMatrix()));
 const sc=target.querySelector(".rd080-matrix-scroll");if(sc){sc.scrollLeft=left;sc.scrollTop=top;}
}
function matrixWidth(m,key,fallback=key==="meta:year"?110:key==="meta:abstract"?340:key==="note:status"||key==="note:priority"?125:235){
 const n=Number(m.widths?.[key]);return Number.isFinite(n)&&n>=110&&n<=900?n:fallback;
}
function matrixTable(m){
 const result=matrixResult(m),page=matrixPage(m,result),{fields,rows}=page,stats=RDCore.matrixStats(result);
 const keys=m.transpose?["fieldTitle",...rows.map(r=>"paper:"+r.key)]:["paperTitle",...fields.map(f=>f.id)];
 const widths=keys.map((key,i)=>matrixWidth(m,key,i===0?240:key==="meta:year"?110:key==="meta:abstract"?340:key==="note:status"||key==="note:priority"?125:235));
 const colgroup=`<colgroup>${keys.map((key,i)=>`<col data-width-key="${v(key)}" style="width:${widths[i]}px"/>`).join("")}</colgroup>`;
 const totalWidth=widths.reduce((sum,n)=>sum+n,0);
 const th=(content,key,drag=false)=>`<th data-width-key="${v(key)}">
 ${content}${drag?`<span class="rd090-drag" data-drag-field="${v(key)}" title="拖动调整字段顺序">⋮⋮</span>`:""}
 <span class="rd090-resize" data-resize-key="${v(key)}" title="拖动调整列宽"></span></th>`;
 const cell=(r,f,i,ri,ci)=>{
  const value=r.values[i],mark=m.marks?.[JSON.stringify([r.key,f.id])],marked=mark==="star";
  return `<td class="rd090-data-cell ${matrixSelected(ri,ci)?"rd090-selected":""} ${m.highlight&&!f.readonly?(String(value).trim()?"rd090-filled":"rd090-empty"):""} ${marked?"rd090-marked":""}"
    data-r="${ri}" data-c="${ci}"><button type="button" class="rd080-cell-button ${f.readonly?"rd090-readonly":""}"
    data-action="matrix-edit-cell" data-key="${v(r.key)}" data-field="${v(f.id)}"
    title="${v(rd090.select?"单击选中；Shift+单击扩展范围":f.readonly?"Zotero 题录只读":"单击编辑")}">${marked?'<span class="rd090-star">★</span> ':""}${v(value||(!f.readonly?"＋ 填写":"—"))}</button></td>`;
 };
 const paper=r=>`<button type="button" class="rd080-paper-link" data-action="matrix-open-note" data-key="${v(r.key)}" title="${v(r.title)}">${v(r.title)}</button>`;
 const fieldHead=(f,i)=>`<div class="rd090-col-label" title="${v(f.rd19Display?.title||f.name)}">${v(f.rd19Display?.name||f.name)}</div>${f.rd19Display?.source?`<span class="rd19-col-source" title="${v(f.rd19Display.title)}">${v(f.rd19Display.source)}</span>`:""}${f.readonly?'<span class="rd090-meta">题录 · 只读</span>':`<span class="rd090-meta">${stats.fields[i].filled}/${result.rows.length} 已填写</span>`}`;
 const pageInfo=`<div class="rd090-pagebar"><div class="rd20-matrix-count">${result.rows.length} / ${result.total} 篇 · ${fields.length} 个字段 · ${rd090.page}/${page.pages} 页</div><div class="rd20-matrix-fill" title="${stats.filled}/${stats.total} 个可编辑单元格已填写"><span>已填写 <strong>${stats.total?stats.percent+"%":"—"}</strong></span><div class="rd090-progress-track"><div style="width:${stats.percent}%"></div></div></div>
 <div class="rd080-toolbar">${btn("‹","matrix-prev",`title="上一页" aria-label="上一页" ${rd090.page<=1?"disabled":""}`,"quiet small")}${btn("›","matrix-next",`title="下一页" aria-label="下一页" ${rd090.page>=page.pages?"disabled":""}`,"quiet small")}
 <select id="rd090-page-size" class="select">${[20,30,50,100].map(n=>`<option value="${n}" ${rd090.size===n?"selected":""}>${n} 篇/页</option>`).join("")}</select></div></div>`;
 const grid=`<div class="rd080-matrix-scroll ${m.compact?"rd090-compact":""} ${rd090.select?"rd090-select-mode":""}">
 <table class="rd080-matrix-table rd090-matrix-table" style="width:${totalWidth}px">${colgroup}
 ${m.transpose?`<thead><tr>${th("分析字段","fieldTitle")}${rows.map(r=>th(paper(r),"paper:"+r.key)).join("")}</tr></thead>
 <tbody>${fields.map((f,i)=>`<tr><th>${fieldHead(f,i)}</th>${rows.map((r,j)=>cell(r,f,i,i,j)).join("")}</tr>`).join("")}</tbody>`:
 `<thead><tr>${th("文献","paperTitle")}${fields.map((f,i)=>th(fieldHead(f,i),f.id,true)).join("")}</tr></thead>
 <tbody>${rows.map((r,j)=>`<tr><th>${paper(r)}</th>${fields.map((f,i)=>cell(r,f,i,j,i)).join("")}</tr>`).join("")}</tbody>`}
 </table>${!rows.length?'<p class="tiny rd080-matrix-count">没有匹配文献，请检查范围和筛选条件。</p>':""}</div>`;
 return `${(m.fieldIds||[]).some(id=>!result.fields.some(f=>f.id===id))?'<div class="notice">部分原字段已归档或不存在，引用仍保留；可在配置中查看，恢复归档条目后重新显示。</div>':""}
 ${result.invalidRules.length?'<div class="notice">部分筛选字段已归档或不存在；为避免误纳入文献，当前筛选结果为空。请调整筛选条件。</div>':""}
 ${rd090.select?`<div class="rd090-selection-bar"><strong>区域选择：<span id="rd090-selection-count">${matrixSelectionLabel()}</span></strong><span class="tiny">单击起点，Shift+单击终点</span>
 ${btn("复制","matrix-copy-range","","small")}${btn("粘贴","matrix-paste-range","","small")}${btn("填充","matrix-fill-range","","small")}${btn("清空","matrix-clear-range","","danger small")}
 ${btn("★ 标记","matrix-mark-range","","small")}${btn("取消标记","matrix-unmark-range","","small")}</div>`:""}
 ${grid}${pageInfo}`;
}


function matrixSortOptions(m){
 const catalog=rd15Catalog(),labels=rd19FieldDisplays(m.fieldIds||[],catalog);
 return [["","默认顺序"],["year-desc","年份降序"],["year-asc","年份升序"],["title","题名排序"],
   ...catalog.filter(f=>!f.archived&&(m.fieldIds||[]).includes(f.id))
      .flatMap(f=>[["asc|"+f.id,(labels.get(f.id)?.label||f.name)+" ↑"],["desc|"+f.id,(labels.get(f.id)?.label||f.name)+" ↓"]])];
}
function matrixSortMenu(m){
 const options=matrixSortOptions(m);
 const current=options.some(([id])=>id===(m.sort||""))?(m.sort||""):"";
 const item=([id,label])=>`<button type="button" class="button small rd12-sort-option" data-action="matrix-set-sort" data-sort="${v(id)}" aria-pressed="${id===current}">
   <span class="rd12-sort-check" aria-hidden="true">${id===current?"✓":""}</span><span>${v(label)}</span></button>`;
 return `<div class="rd12-sort-group" role="group" aria-label="排序方式">
   <div class="rd12-sort-label">排序方式</div>${options.slice(0,4).map(item).join("")}
   ${options.length>4?`<div class="rd12-sort-label rd12-sort-divider">按分析字段排序</div>${options.slice(4).map(item).join("")}`:""}
 </div><div class="rd12-sort-divider rd12-sort-save">${btn("保存搜索","matrix-save-query","","small")}</div>`;
}
async function matrixSetSort(value){
 const m=selectedMatrix();
 if(!m||!matrixSortOptions(m).some(([id])=>id===value))return;
 if($("#rd-matrix-cell-editor")){toast("请先保存或取消正在编辑的单元格");return;}
 const previous=m.sort||"";
 if(previous!==value){
   m.sort=value;
   try{await persist();}catch(err){m.sort=previous;throw err;}
 }
 rd090.page=1;
 matrixRefresh();
 // Update the original hidden menu as well, so reopening shows the current sort.
 for(const b of all(".rd12-sort-option")){
   const chosen=b.dataset.sort===value;
   b.setAttribute("aria-pressed",String(chosen));
   const mark=b.querySelector(".rd12-sort-check");if(mark)mark.textContent=chosen?"✓":"";
 }
}

function matrices(){
 const m=selectedMatrix();if(m)D.selectedMatrix=m.id;
 const list=D.db.matrices||[];
 const sidebar=`<aside class="rd080-matrix-list rd20-matrix-nav" aria-label="我的矩阵">
 <div class="rd20-pane-title"><strong>我的矩阵</strong>${btn(rdIcon("plus"),"new-matrix",'title="新建矩阵" aria-label="新建矩阵"',"quiet small rd20-icon")}</div>
 <div class="rd20-matrix-items" role="group" aria-label="矩阵列表">
 ${list.map(x=>`<button type="button" class="rd20-matrix-item ${x.id===m?.id?"active":""}" data-action="choose-matrix" data-id="${v(x.id)}" aria-current="${x.id===m?.id?"true":"false"}" title="${v(x.name||"未命名矩阵")}">${rdIcon("matrix")}<span>${v(x.name||"未命名矩阵")}</span></button>`).join("")||'<p class="tiny rd20-list-empty">尚未创建矩阵</p>'}
 </div><div class="rd20-pane-bottom">${list.length} 个矩阵</div></aside>`;
 const wrap=body=>`<div class="rd080-matrix-layout rd092-split rd20-matrix-workspace" data-split="matrices">${sidebar}${rd092Grip("matrix","矩阵列表宽度")}${body}</div>`;
 if(!m)return wrap(`<section class="rd080-matrix-main rd10-matrix-main rd20-empty-workspace"><div class="plain-empty"><h3>新建文献矩阵</h3><p>选择文献与比较条目，开始横向研究。</p>${btn("新建矩阵","new-matrix","","primary")}</div></section>`);
 const scopeName=rd090Scopes.find(([id])=>id===(m.scope?.mode||"manual"))?.[1]||"手动选择";
 const edit=rd092More("编辑",
   btn(rd090.select?"退出区域选择":"选择区域","matrix-select-mode","",rd090.select?"primary small":"small")+
   btn("撤销","matrix-undo","","small")+btn("重做","matrix-redo","","small"));
 const more=rd092More("更多",
   btn("导出 Excel","matrix-export",'data-format="xlsx"',"small")+
   btn("导出 CSV","matrix-export",'data-format="csv"',"small")+
   btn("导出比较笔记","matrix-summary-export","","small")+
   btn("字段统计","matrix-stats","","small")+
   btn(m.transpose?"文献为行":"文献为列","matrix-transpose","","small")+
   btn(m.compact?"完整文本":"紧凑视图","matrix-compact","","small")+
   btn(m.highlight?"关闭填写标色":"填写状态标色","matrix-highlight","","small")+
   btn("重置列宽","matrix-reset-width","","small")+
   btn("复制矩阵","matrix-duplicate","","small")+
   btn("删除矩阵","delete-matrix",`data-id="${v(m.id)}"`,"danger small"));
 const sort=matrixSortMenu(m);
 return wrap(`<section class="rd080-matrix-main rd10-matrix-main rd20-matrix-main">
 <div class="rd20-matrix-title"><h1 title="${v(m.name||"未命名矩阵")}">${v(m.name||"未命名矩阵")}</h1><span class="tiny" title="矩阵中的修改同步至通用笔记">${v(scopeName)}${m.filters?.length?" · "+m.filters.length+" 条筛选":""}</span></div>
 <div class="rd080-toolbar rd10-matrix-toolbar rd20-toolbar" role="toolbar" aria-label="文献矩阵工具栏">
 <div class="rd20-search"><svg class="rd092-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></svg><input class="input" id="rd-matrix-query" aria-label="搜索当前矩阵" placeholder="搜索矩阵…" value="${v(D.matrixQuery||"")}"/></div>
 <div class="rd20-toolbar-group">${rd092More("排序",sort)}${btn("范围与字段","edit-matrix",`data-id="${v(m.id)}" title="配置文献范围、筛选及显示字段"`,"quiet small")}${edit}</div>
 <div class="rd20-toolbar-group rd20-tools-end">${btn("并排比较","matrix-compare","","primary small")}${btn("比较结论","matrix-summaries","","quiet small")}${more}</div>
 </div>
 <div id="rd-matrix-table">${matrixTable(m)}</div></section>`);
}

function scopeOptions(mode){
 if(mode==="folder")return D.collections.map(c=>[String(c.id),c.name]);
 if(mode==="project")return D.db.projects.map(p=>[p.id,p.name]);
 if(mode==="section")return D.db.sections.map(s=>[s.id,RDCore.sectionPath(D.db,s.id)]);
 return [];
}

function rd19Source(mode){return ["project","section"].includes(mode)?"outline":mode;}
function rd19ScopeSource(mode){
 const selected=rd19Source(mode),options=[["saved","智研已整理文献"],["folder","Zotero 文件夹"],["outline","论文项目与章节"],["manual","手动选择"]];
 const option=([id,label])=>`<option value="${v(id)}" ${id===selected?"selected":""}>${v(label)}</option>`;
 return `<div class="field rd19-scope-field"><label for="form-scopeMode">文献范围</label><select class="select" id="form-scopeMode" name="scopeMode">${options.map(option).join("")}<optgroup label="更多范围">${option(["all","Zotero 全部文献"])}</optgroup></select></div>`;
}
function rd19OutlineGroups(){
 // Keep archived and historical existing scopes selectable. This is a read-only
 // scope picker, not a chapter-link operation.
 return (D.db.projects||[]).map(project=>{
   const sections=(D.db.sections||[]).filter(s=>s.projectId===project.id),byId=new Map(sections.map(s=>[s.id,s]));
   const children=new Map(),seen=new Set(),rows=[];
   for(const sec of sections){
     const parent=byId.has(sec.parentId)&&sec.parentId!==sec.id?sec.parentId:"";
     if(!children.has(parent))children.set(parent,[]);
     children.get(parent).push(sec);
   }
   for(const list of children.values())list.sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0));
   function walk(sec,depth){
     if(seen.has(sec.id))return;seen.add(sec.id);
     rows.push([`section:${sec.id}`,"　".repeat(Math.min(depth+1,8))+(sec.name||"未命名章节")+(sec.archived?"（已归档）":"")]);
     for(const child of children.get(sec.id)||[])walk(child,depth+1);
   }
   for(const root of children.get("")||[])walk(root,0);
   for(const sec of sections)if(!seen.has(sec.id))walk(sec,0);
   return [project.name+(project.archived?"（已归档）":""),[[`project:${project.id}`,"整个项目："+project.name],...rows]];
 });
}
function scopeTarget(mode,id="",oldMode=""){
 if(mode==="outline"){
   const groups=rd19OutlineGroups(),value=id?`${oldMode||"project"}:${id}`:"";
   const known=groups.some(([,rows])=>rows.some(([key])=>key===value));
   const option=([key,name])=>`<option value="${v(key)}" ${key===value?"selected":""}>${v(name)}</option>`;
   return `<div class="field"><label for="form-scopeId">选择项目或章节</label><select id="form-scopeId" name="scopeId" class="select"><option value="">请选择</option>${value&&!known?option([value,"原范围已移除（保留）"]):""}${groups.map(([name,rows])=>`<optgroup label="${v(name)}">${rows.map(option).join("")}</optgroup>`).join("")}</select></div>`;
 }
 if(mode==="folder"){
   const options=scopeOptions(mode);
   if(id&&!options.some(([key])=>key===String(id)))options.unshift([String(id),"原范围已移除（保留）"]);
   return select("选择 Zotero 文件夹","scopeId",[["","请选择"],...options],String(id||""));
 }
 return "";
}
function rd19ReadScope(form){
 const source=form.elements.namedItem("scopeMode").value,raw=form.elements.namedItem("scopeId")?.value||"";
 let mode=source,id=raw;
 if(source==="outline"){
   const i=raw.indexOf(":");
   mode=i>0?raw.slice(0,i):"project";id=i>0?raw.slice(i+1):"";
   if(!["project","section"].includes(mode)){mode="project";id="";}
 }
 return {mode,id,children:form.elements.namedItem("scopeChildren").checked};
}
function rd19ScopeHelp(form){
 const scope=rd19ReadScope(form),source=form.elements.namedItem("scopeMode").value;
 const messages={
   saved:"动态纳入已有智研笔记、章节关联或小节笔记的文献。",
   folder:"随所选 Zotero 文件夹更新，可包含子文件夹。",
   manual:"固定范围，只纳入你勾选的文献。",
   all:"动态纳入当前已读取的全部 Zotero 文献，包括未整理的文献。",
   project:"随项目及各章节更新，同一文献只计一次；比较通用笔记。",
   section:"随指定章节更新，不含子章节；比较通用笔记。"
 };
 const help=form.querySelector("#rd19-scope-help");
 if(help){
   const sec=scope.mode==="section"?D.db.sections.find(s=>s.id===scope.id):null;
   const project=sec?D.db.projects.find(p=>p.id===sec.projectId):null;
   const prefix=project?project.name+" · ":"";
   help.textContent=source==="outline"&&!scope.id?"选择整个项目或一个具体章节，比较文献的通用笔记。":prefix+(messages[scope.mode]||"");
 }
}
function rd19ScopeChange(form){
 const source=form.elements.namedItem("scopeMode").value;
 const st=form.rd15State;
 const remembered=st?.scopeChoices?.get(source);
 $("#rd090-manual-picker").hidden=source!=="manual";
 $("#rd090-folder-children").hidden=source!=="folder";
 mountHTML($("#rd090-scope-target"),scopeTarget(source,remembered?.id||"",remembered?.mode||""));
 rd19ScopeHelp(form);rd15RefreshCoverage();
}

// v0.9.9.8: a field's stable ID, not its name or template, defines its identity.
function rd15Catalog(){
 const templates=D.db.templates||[],byId=new Map();
 const catalog=RDCore.matrixFields(D.db).map(f=>({...f}));
 for(const f of D.db.fields||[])if(f.archived)catalog.push({...f,id:"custom:"+f.id,archived:true});
 for(const f of catalog)if(!byId.has(f.id))byId.set(f.id,f);
 const list=[...byId.values()],names=new Map();
 for(const f of list){
   f.base=/^(meta|note):/.test(f.id);
   f.legacy=f.id.startsWith("analysis:legacy");
   f.history=!!(f.legacy||f.archived);
   f.templateNames=templates.filter(t=>rd14TemplateIds(t).includes(f.id)).map(t=>t.name);
   f.kindName=f.id.startsWith("meta:")?"Zotero 题录":f.id.startsWith("note:")?"阅读信息":f.id.startsWith("analysis:")?"通用条目":"自定义条目";
   f.source=f.base?f.kindName:f.templateNames.length?f.templateNames.join(" / "):f.legacy?"旧版兼容字段":"未纳入模板";
   f.detail=[f.source,...(f.base?[]:[f.kindName]),...(f.archived?["已归档"]:f.legacy?["历史兼容"]:[])].join(" · ");
   const key=String(f.name||f.id).trim().normalize("NFKC");
   f.nameKey=key;names.set(key,(names.get(key)||0)+1);
 }
 const labels=new Map();
 for(const f of list){
   f.duplicate=names.get(f.nameKey)>1;
   f.label=f.name+(f.duplicate?"（"+(f.base?f.kindName:f.kindName+" · "+f.source)+"）":"")+(f.archived?"（已归档）":"");
   labels.set(f.label,(labels.get(f.label)||0)+1);
 }
 for(const f of list)if(labels.get(f.label)>1)f.label+=" ["+f.id+"]";
 return list;
}
function rd15FieldInfo(id,catalog=rd15Catalog()){
 return catalog.find(f=>f.id===id)||{id,name:id,label:"不可用字段："+id,source:"原字段不存在",detail:"历史引用 · 字段不存在",history:true,missing:true};
}
function rd15FieldLabel(id,catalog=rd15Catalog()){return rd15FieldInfo(id,catalog).label;}

function rd19FieldDisplays(ids,catalog=rd15Catalog()){
 const fields=[...new Set(ids)].map(id=>rd15FieldInfo(id,catalog)),counts=new Map();
 for(const f of fields){
   const k=f.nameKey||String(f.name).normalize("NFKC").trim();
   counts.set(k,(counts.get(k)||0)+1);
 }
 const result=new Map();
 for(const f of fields){
   const k=f.nameKey||String(f.name).normalize("NFKC").trim();
   const peers=fields.filter(g=>(g.nameKey||String(g.name).normalize("NFKC").trim())===k);
   let source="";
   if(counts.get(k)>1){
     const unique=(value,fn)=>!!value&&peers.filter(g=>fn(g)===value).length===1;
     const preferred=f.templateNames?.[0]||f.kindName||f.source||"";
     source=unique(preferred,g=>g.templateNames?.[0]||g.kindName||g.source||"")?preferred:
       unique(f.kindName,g=>g.kindName)?f.kindName:
       unique(f.source,g=>g.source)?f.source:f.id;
   }
   const title=[f.name,f.detail,f.id].filter(Boolean).join(" · ");
   result.set(f.id,{name:f.name,source,title,label:f.name+(source?" · "+source:"")});
 }
 const labelCounts=new Map();
 for(const x of result.values())labelCounts.set(x.label,(labelCounts.get(x.label)||0)+1);
 for(const [id,x] of result)if(labelCounts.get(x.label)>1){
   x.source=x.source?x.source+" · "+id:id;x.label=x.name+" · "+x.source;
 }
 return result;
}
function rd19MatrixLabel(field,m=selectedMatrix()){
 const catalog=rd15Catalog(),ids=[...(m?.fieldIds||[]),field];
 return rd19FieldDisplays(ids,catalog).get(field)?.label||rd15FieldLabel(field,catalog);
}

function rd15Form(){
 const form=$("#rd-matrix-form");return form?.rd15State?form:null;
}
function rd15PickerMarkup(m){
 const templates=D.db.templates||[],first=rd14DefaultTemplate()||templates[0];
 return `<section class="rd15-picker" aria-label="矩阵显示字段">
 <div class="rd15-picker-head"><div><h3>比较条目</h3><p class="tiny">从模板中选择，右侧顺序即矩阵列顺序。</p></div><span class="tiny" id="rd15-scope-count" aria-live="polite"></span></div>
 <div class="rd15-picker-controls">
 <select id="rd15-source" class="select" aria-label="字段来源">
 <option value="template" ${first?"selected":""}>笔记模板</option><option value="base" ${!first?"selected":""}>基础信息</option><option value="all">全部当前条目</option><option value="history">历史兼容字段</option></select>
 <select id="rd15-template" class="select" aria-label="选择笔记模板" ${!first?"hidden":""}>
 ${templates.map(t=>`<option value="${v(t.id)}" ${t.id===first?.id?"selected":""}>${v(t.name)}${t.id===rd14DefaultTemplate()?.id?" · 默认":""}</option>`).join("")||'<option value="">暂无模板</option>'}</select>
 </div>
 <input type="search" class="input" id="rd15-query" placeholder="搜索字段名称或来源…" aria-label="搜索候选字段"/>
 <div class="rd15-columns">
 <section class="rd15-pane"><div class="rd15-pane-head"><strong>候选字段 <span class="tiny" id="rd15-candidate-count"></span></strong>
 ${btn("全选可见","rd15-select-visible","","small")}</div><div id="rd15-candidates" class="rd15-list"></div></section>
 <section class="rd15-pane"><div class="rd15-pane-head"><strong>已选字段 <span class="tiny" id="rd15-picked-count"></span></strong>
 ${btn("清空","rd15-clear","","small")}</div><div id="rd15-selected" class="rd15-list"></div></section>
 </div><p class="tiny rd15-picker-foot">填写数量按筛选前的文献范围统计。同名条目仍独立保存。</p></section>`;
}
function rd15InitPicker(m){
 const form=$("#rd-matrix-form");if(!form)return;
 form.rd15State={catalog:rd15Catalog(),selected:[...new Set(m.fieldIds||[])],counts:new Map(),total:0,scopeChoices:new Map()};
 rd15UpdateCoverage(form);
 rd15Paint(form);
}
function rd15UpdateCoverage(form=rd15Form()){
 if(!form)return;
 const s=form.rd15State,scope=rd19ReadScope(form);
 const paperRefs=[...form.querySelectorAll("[data-matrix-paper]:checked")].map(x=>x.dataset.matrixPaper);
 s.scopeChoices.set(form.elements.namedItem("scopeMode").value,scope);
 const keys=RDCore.matrixMembership(D.db,D.items,{scope,paperRefs},D.collections);
 const map=new Map(D.items.map(p=>[RDCore.ref(p),p]));
 s.total=keys.length;s.counts=new Map();
 for(const f of s.catalog){
   let count=0;
   for(const key of keys)if(String(RDCore.matrixValue(D.db,key,f.id,map.get(key)||{})).trim())count++;
   s.counts.set(f.id,count);
 }
 rd19ScopeHelp(form);rd19FilterSummary(form);
}
function rd15Candidates(form=rd15Form()){
 if(!form)return [];
 const s=form.rd15State,source=$("#rd15-source").value;
 let fields;
 if(source==="template"){
   const t=D.db.templates.find(t=>t.id===$("#rd15-template").value),map=new Map(s.catalog.map(f=>[f.id,f]));
   fields=rd14TemplateIds(t).map(id=>map.get(id)).filter(f=>f&&!f.history);
 }else if(source==="base")fields=s.catalog.filter(f=>f.base);
 else if(source==="history")fields=s.catalog.filter(f=>f.history);
 else fields=s.catalog.filter(f=>!f.base&&!f.history);
 const q=$("#rd15-query").value.trim().toLocaleLowerCase();
 return fields.filter(f=>!q||[f.name,f.label,f.detail,f.id].join(" ").toLocaleLowerCase().includes(q));
}
function rd15Count(s,f){
 return f.missing?"不可用":s.total?(s.counts.get(f.id)||0)+"/"+s.total:"—";
}
function rd15Paint(form=rd15Form(),left=true){
 if(!form)return;
 const s=form.rd15State,catalog=s.catalog;
 $("#rd15-template").hidden=$("#rd15-source").value!=="template";
 if(left){
   const list=$("#rd15-candidates"),top=list.scrollTop;
   const candidates=rd15Candidates(form);
   $("#rd15-candidate-count").textContent="("+candidates.length+")";
   mountHTML(list,candidates.map(f=>`<label class="rd15-candidate" title="${v(f.label+" · "+f.id)}">
   <input type="checkbox" data-rd15-candidate="${v(f.id)}" ${s.selected.includes(f.id)?"checked":""} ${f.archived?"disabled":""}/>
   <span class="rd15-field-text"><strong>${v(f.name)}</strong><small>${v(f.detail)}${f.duplicate?" · "+v(f.id):""}${f.readonly?" · 只读":""}</small></span>
   <span class="rd15-field-count" title="有内容的文献数 / 范围文献数">${rd15Count(s,f)}</span></label>`).join("")||'<p class="tiny rd15-empty">没有匹配字段。可切换来源或搜索关键词。</p>');
   list.scrollTop=top;
 }else for(const el of all("#rd15-candidates [data-rd15-candidate]"))el.checked=s.selected.includes(el.dataset.rd15Candidate);
 const selected=$("#rd15-selected"),top=selected.scrollTop;
 $("#rd15-picked-count").textContent="("+s.selected.length+")";
 mountHTML(selected,s.selected.map((id,i)=>{
   const f=rd15FieldInfo(id,catalog);
   return `<div class="rd15-chosen" data-rd15-chosen="${v(id)}">
   <span class="rd15-index">${i+1}</span><div class="rd15-field-text" title="${v(f.label+" · "+f.id)}"><strong>${v(f.name)}</strong>
   <small>${v(f.detail)}${f.duplicate?" · "+v(f.id):""}${f.archived?" · 恢复后可显示":""}${f.readonly?" · 只读":""}</small><small>${rd15Count(s,f)} 已填写</small></div>
   <div class="rd15-order">${btn("↑","rd15-up",`data-id="${v(id)}" title="上移字段" aria-label="上移字段" ${i===0?"disabled":""}`,"small")}${btn("↓","rd15-down",`data-id="${v(id)}" title="下移字段" aria-label="下移字段" ${i===s.selected.length-1?"disabled":""}`,"small")}${btn("×","rd15-remove",`data-id="${v(id)}" title="移除字段" aria-label="移除字段"`,"small")}</div></div>`;
 }).join("")||'<p class="tiny rd15-empty">从左侧勾选字段。</p>');
 selected.scrollTop=top;
 rd15SyncFilters(form);
}
function rd15PickAction(a,id){
 const form=rd15Form();if(!form)return;
 const s=form.rd15State,ids=s.selected,i=ids.indexOf(id);
 if(a==="rd15-select-visible")s.selected=[...new Set([...ids,...rd15Candidates(form).filter(f=>!f.archived).map(f=>f.id)])];
 else if(a==="rd15-clear")s.selected=[];
 else if(a==="rd15-remove")s.selected=ids.filter(x=>x!==id);
 else if(a==="rd15-up"&&i>0)[ids[i-1],ids[i]]=[ids[i],ids[i-1]];
 else if(a==="rd15-down"&&i>=0&&i<ids.length-1)[ids[i+1],ids[i]]=[ids[i],ids[i+1]];
 rd15Paint(form,false);
}
function rd15RefreshCoverage(){
 const form=rd15Form();if(form){rd15UpdateCoverage(form);rd15Paint(form);}
}


const rd19BaseFilterIds=["meta:title","meta:authors","meta:year","meta:journal","meta:tags"];
const rd19ReadingFilterIds=["note:status","note:priority","note:tags"];
function rd19FilterGroups(selected,ids=[],catalog=rd15Catalog(),showOther=false){
 const used=new Set(),groups=[],byId=new Map(catalog.map(f=>[f.id,f]));
 const add=(label,list)=>{
   const rows=[];
   for(const id of list){
     if(used.has(id))continue;
     const f=byId.get(id);
     if(!f||f.archived&&id!==selected)continue;
     used.add(id);rows.push(f);
   }
   if(rows.length)groups.push([label,rows]);
 };
 add("基础信息",rd19BaseFilterIds);
 add("阅读管理",rd19ReadingFilterIds);
 add("当前矩阵条目",ids);
 if(showOther){
   add("其他字段",catalog.filter(f=>!f.history&&!f.archived).map(f=>f.id));
   add("历史兼容",catalog.filter(f=>f.history&&!f.archived).map(f=>f.id));
 }
 // A saved condition is always visible, even if it uses a hidden or missing field.
 if(selected&&!used.has(selected))groups.push(["当前条件使用的其他字段",[rd15FieldInfo(selected,catalog)]]);
 return groups;
}
function rd15FilterMarkup(selected,ids=[],catalog=rd15Catalog(),showOther=false){
 const groups=rd19FilterGroups(selected,ids,catalog,showOther);
 const labels=rd19FieldDisplays(groups.flatMap(([,rows])=>rows.map(f=>f.id)),catalog);
 return groups.map(([label,rows])=>`<optgroup label="${v(label)}">${rows.map(f=>{
   const display=labels.get(f.id),name=f.missing?f.label:f.id==="meta:year"?"发表年份":display?.label||f.name;
   return `<option value="${v(f.id)}" ${f.id===selected?"selected":""} title="${v(display?.title||f.detail||f.name)}">${v(name+(f.archived?"（已归档）":""))}</option>`;
 }).join("")}</optgroup>`).join("");
}
function rd15SyncFilters(form){
 const st=form.rd15State,showOther=!!form.querySelector("#rd19-filter-other")?.checked;
 for(const control of form.querySelectorAll("[data-rule-field]")){
   const selected=control.value,markup=rd15FilterMarkup(selected,st.selected,st.catalog,showOther);
   if(control.rd19Markup===markup)continue;
   const parsed=new DOMParser().parseFromString("<select>"+markup+"</select>","text/html");
   control.replaceChildren(...Array.from(parsed.querySelector("select").children).map(n=>document.importNode(n,true)));
   control.value=selected;control.rd19Markup=markup;
 }
}
function filterRow(rule={},ids=rd15Form()?.rd15State.selected||[]){
 const selected=rule.field||"meta:year",op=rule.op||"gte";
 const options=rd090Ops.some(([id])=>id===op)?rd090Ops:[[op,"原操作不可用（保留）"],...rd090Ops];
 return `<div class="rd090-filter-row"><select class="select" data-rule-field aria-label="筛选字段">${rd15FilterMarkup(selected,ids,rd15Form()?.rd15State.catalog||rd15Catalog(),!!$("#rd19-filter-other")?.checked)}</select>
 <select class="select" data-rule-op aria-label="筛选方式">${options.map(([id,label])=>`<option value="${v(id)}" ${id===op?"selected":""}>${v(label)}</option>`).join("")}</select>
 <input class="input" data-rule-value aria-label="筛选值" placeholder="${selected==="meta:year"?"例如：2020":"筛选值"}" value="${v(rule.value??"")}" ${["empty","filled"].includes(op)?"disabled":""}/>
 ${btn("移除","matrix-filter-remove","","small")}</div>`;
}
function rd19ReadFilters(form){
 return [...form.querySelectorAll(".rd090-filter-row")].map(row=>({
   field:row.querySelector("[data-rule-field]").value,op:row.querySelector("[data-rule-op]").value,value:row.querySelector("[data-rule-value]").value.trim()
 }));
}
function rd19FilterValidation(filters){
 if(filters.some(f=>!["empty","filled"].includes(f.op)&&!f.value))return "请输入筛选值，或选择为空 / 不为空";
 if(filters.some(f=>["gte","lte"].includes(f.op)&&!Number.isFinite(Number(f.value))))return "数值筛选需要有效数字";
 return "";
}
function rd19FilterSummary(form=rd15Form()){
 if(!form)return;
 const filters=rd19ReadFilters(form),n=filters.length;
 form.querySelector("#rd19-filter-join").hidden=n<2;
 form.querySelector("#rd19-filter-other-wrap").hidden=n===0;
 form.querySelector("#rd19-filter-status").textContent=n?`${n} 个条件`:"未设置";
 const count=form.querySelector("#rd15-scope-count"),total=form.rd15State.total;
 if(!count)return;
 const scopeText=`文献范围 · ${total} 篇`;
 if(!n){count.textContent=scopeText;return;}
 if(rd19FilterValidation(filters)){count.textContent=scopeText+" · 筛选条件待填写";return;}
 const scope=rd19ReadScope(form),paperRefs=[...form.querySelectorAll("[data-matrix-paper]:checked")].map(x=>x.dataset.matrixPaper);
 const result=RDCore.matrixRows(D.db,D.items,{scope,paperRefs,fieldIds:[],filters,filterJoin:form.elements.namedItem("filterJoin").value},"","",D.collections);
 count.textContent=scopeText+` · 筛选后 ${result.rows.length} 篇`+(result.invalidRules.length?"（含不可用条件）":"");
}
function rd19FilterControlChange(control){
 const row=control.closest(".rd090-filter-row"),form=rd15Form();if(!row||!form)return;
 const field=row.querySelector("[data-rule-field]"),op=row.querySelector("[data-rule-op]"),value=row.querySelector("[data-rule-value]");
 if(control===field){
   // A new field is an explicit user edit. Choose an intelligible default
   // only when the previous comparison would be inappropriate.
   const info=rd15FieldInfo(field.value,form.rd15State.catalog),numeric=field.value==="meta:year"||info.type==="number";
   if(!numeric&&["gte","lte"].includes(op.value))op.value=info.type==="select"?"eq":"contains";
   else if(numeric&&["contains","not-contains"].includes(op.value))op.value="gte";
 }
 value.placeholder=field.value==="meta:year"?"例如：2020":"筛选值";
 value.disabled=["empty","filled"].includes(op.value);
 rd19FilterSummary(form);
}

function matrixEditor(id=""){
 const m=(D.db.matrices||[]).find(x=>x.id===id)||{name:"",paperRefs:[],fieldIds:["meta:year"],scope:{mode:"saved"}};
 const scope=m.scope||{mode:"manual"},mode=scope.mode||"manual",source=rd19Source(mode);
 const map=new Map(D.items.map(p=>[RDCore.ref(p),p]));
 const keys=[...new Set([...(m.paperRefs||[]),...map.keys(),...RDCore.allSavedPaperRefs(D.db)])];
 modal(id?"配置矩阵":"新建文献矩阵","MATRIX SETTINGS",`<form id="rd-matrix-form" data-id="${v(id)}">
 ${input("矩阵名称","name",m.name,"例如：因果识别策略比较")}
 ${rd19ScopeSource(mode)}
 <div id="rd090-scope-target">${scopeTarget(source,scope.id,mode)}</div>
 <label id="rd090-folder-children" ${mode==="folder"?"":"hidden"}><input type="checkbox" name="scopeChildren" ${scope.children!==false?"checked":""}/> 包含子文件夹</label>
 <p class="tiny rd19-scope-help" id="rd19-scope-help"></p>
 <div id="rd090-manual-picker" ${mode==="manual"?"":"hidden"}><div class="field"><label>选择文献（${keys.length} 篇可选）</label>
 <input class="input" id="rd-matrix-picker-search" placeholder="按题名、作者、年份筛选…"/>
 <div class="rd080-toolbar">${btn("全选当前可见","matrix-pick-all","","small")}${btn("清空当前可见","matrix-pick-none","","small")}</div>
 <div class="rd080-picker">${keys.map(key=>{const p=map.get(key)||D.db.notes[key]?.metadata||{},title=p.title||key;
 return `<label class="rd080-pick" data-matrix-search="${v([title,p.authors,p.year,key].join(" ").toLocaleLowerCase())}">
 <input type="checkbox" data-matrix-paper="${v(key)}" ${(m.paperRefs||[]).includes(key)?"checked":""}/><span>${v(title)}<small>${v(p.authors||"")} · ${v(p.year||"")} · ${v(key)}</small></span></label>`;}).join("")}</div></div></div>
 <details class="rd19-filter" id="rd19-filter" ${(m.filters||[]).length?"open":""}>
 <summary><strong>高级筛选</strong><span class="tiny">选填</span><span class="rd19-filter-status tiny" id="rd19-filter-status"></span></summary>
 <div class="rd19-filter-body">
 <div class="rd19-filter-tools">
 <div id="rd19-filter-join" ${(m.filters||[]).length<2?"hidden":""}><select class="select" name="filterJoin" aria-label="条件关系"><option value="and" ${m.filterJoin!=="or"?"selected":""}>同时满足所有条件</option><option value="or" ${m.filterJoin==="or"?"selected":""}>满足任一条件</option></select></div>
 <label id="rd19-filter-other-wrap" ${(m.filters||[]).length?"":"hidden"}><input type="checkbox" id="rd19-filter-other"/> 查看其他字段</label>
 </div>
 <div id="rd090-filter-list">${(m.filters||[]).map(rule=>filterRow(rule,m.fieldIds||[])).join("")}</div>
 ${btn("＋ 添加条件","matrix-filter-add","","small")}</div>
 </details>
 ${rd15PickerMarkup(m)}</form>`,
 `${btn("取消","close-modal")}${btn("保存矩阵","save-matrix","","primary")}`);
 $("#modal-root .drawer")?.classList.add("rd090-wide-drawer","rd15-matrix-drawer");
 $("#rd-matrix-form")?.addEventListener("submit",e=>e.preventDefault());
 rd15InitPicker(m);
}
async function saveMatrix(){
 const form=$("#rd-matrix-form"),name=form.elements.namedItem("name").value.trim();
 if(!name)return toast("请输入矩阵名称");
 const paperRefs=[...form.querySelectorAll("[data-matrix-paper]:checked")].map(x=>x.dataset.matrixPaper);
 const fieldIds=[...new Set(form.rd15State?.selected||[])];
 const scope=rd19ReadScope(form),{mode,id}=scope;
 if(!fieldIds.length||mode==="manual"&&!paperRefs.length)return toast("请选择字段；手动矩阵还需选择文献");
 if(["folder","project","section"].includes(mode)&&!id)return toast("请选择范围");
 const filters=rd19ReadFilters(form),error=rd19FilterValidation(filters);
 if(error){form.querySelector("#rd19-filter").open=true;return toast(error);}
 D.db.matrices=D.db.matrices||[];
 const old=D.db.matrices.find(x=>x.id===form.dataset.id);
 const data={name,paperRefs,fieldIds,scope,filters,filterJoin:form.elements.namedItem("filterJoin").value};
 if(old){
  // Historical references are retained in the selected list unless explicitly removed.
  Object.assign(old,data);D.selectedMatrix=old.id;
 }else{const mid=RDCore.uid();D.db.matrices.push({id:mid,...data,sort:"",transpose:false});D.selectedMatrix=mid;}
 await persist();$("#modal-root").replaceChildren();selectMatrix(D.selectedMatrix);toast("矩阵已保存");
}
function editMatrixCell(t){
 const m=selectedMatrix(),f=RDCore.matrixFields(D.db).find(x=>x.id===t.dataset.field);
 if(!m||!f||f.readonly)return;
 const key=t.dataset.key,p=D.items.find(p=>RDCore.ref(p)===key);
 const prior=$("#rd-matrix-cell-editor");if(prior){toast("请先保存或取消正在编辑的单元格");return;}
 mountHTML(t.closest("td"),`<div id="rd-matrix-cell-editor" data-key="${v(key)}" data-field="${v(f.id)}">
 ${rdFieldControl(f,RDCore.matrixValue(D.db,key,f.id,p),"data-cell-value",f.id)}
 <div class="rd080-toolbar">${btn("保存","matrix-save-cell","","primary small")}${btn("取消","matrix-cancel-cell","","small")}</div></div>`);
 $("#rd-matrix-cell-editor [data-cell-value]")?.focus();
}
async function applyMatrixChanges(changes){
 const tx=RDCore.matrixBatch(D.db,D.items,changes);
 if(tx.length){
   const h=matrixHistory();h.undo.push(tx);if(h.undo.length>20)h.undo.shift();h.redo=[];
   rdMatrixHistoryDirty=true;
   await persist();
 }else if(rdSaveFailed)await persist();
 return tx.length;
}
async function saveMatrixCell(){
 const editor=$("#rd-matrix-cell-editor");if(!editor)return;
 const key=editor.dataset.key,field=editor.dataset.field,val=editor.querySelector("[data-cell-value]").value;
 await applyMatrixChanges([{key,field,value:val}]);matrixRefresh();toast("单元格已保存到文献笔记");await rdDeliverQueuedExcerpt();
}
async function matrixUndoRedo(undo){
 const h=matrixHistory(),from=undo?h.undo:h.redo,to=undo?h.redo:h.undo,tx=from[from.length-1];
 if(!tx)return toast(undo?"没有可撤销的矩阵修改":"没有可重做的矩阵修改");
 RDCore.replayMatrixBatch(D.db,D.items,tx,undo);
 from.pop();to.push(tx);rdMatrixHistoryDirty=true;await persist();matrixRefresh();toast(undo?"已撤销矩阵修改":"已重做矩阵修改");
}
function requireMatrixRange(editable=true){
 const range=matrixSelection();
 if(!range.length)throw Error("请开启区域选择，并先选择单元格");
 if(editable&&range.flat().some(c=>c.readonly))throw Error("选中区域包含只读题录字段，请重新选择");
 return range;
}
function matrixBatchPreview(changes){
 const changed=changes.filter(c=>String(c.expected??"")!==String(c.value??""));
 if(!changed.length)return toast("没有需要修改的内容");
 rd090Pending={matrixId:selectedMatrix().id,changes};
 const catalog=new Map(rd15Catalog().map(f=>[f.id,f.label])),papers=new Map(matrixResult().rows.map(r=>[r.key,r.title]));
 modal("批量修改预览","BATCH PREVIEW",`<div class="notice">将修改 ${changed.length} 个单元格（${new Set(changed.map(c=>c.key)).size} 篇文献）。所有目标会一起校验，修改同步至通用笔记。空白内容将清空对应单元格。</div>
 ${changed.slice(0,15).map(c=>`<div class="rd090-preview"><strong>${v(papers.get(c.key)||c.key)} · ${v(catalog.get(c.field)||c.field)}</strong><div class="rd090-before">${v(short(c.expected||"（空）",220))}</div><div class="rd090-after">${v(short(c.value||"（空）",220))}</div></div>`).join("")}
 ${changed.length>15?`<p class="tiny">另有 ${changed.length-15} 个待修改单元格。</p>`:""}`,
 `${btn("取消","close-modal")}${btn("确认写入笔记","matrix-confirm-batch","","primary")}`);
}
function matrixPasteDialog(){
 requireMatrixRange(false);
 modal("粘贴 Excel / TSV","PASTE MATRIX",`<form id="rd090-paste-form">${textarea("粘贴表格内容（Tab 分列、换行分行）","text","","支持带引号的多行文本")}
 <p class="tiny">单个起始单元格可向右下扩展；已选矩形区域必须与粘贴尺寸一致。只允许当前页内的可编辑字段。请勿粘贴表头。</p></form>`,
 `${btn("取消","close-modal")}${btn("预览粘贴","matrix-preview-paste","","primary")}`);
}
function matrixFillDialog(){
 requireMatrixRange();
 modal("批量填充","FILL RANGE",`<form id="rd090-fill-form">${textarea("填写相同内容","text","","所有选中单元格均使用该值")}</form>`,
 `${btn("取消","close-modal")}${btn("预览填充","matrix-preview-fill","","primary")}`);
}
function matrixCompareDialog(prior=null){
 const result=matrixResult(),m=selectedMatrix(),fields=result.fields;
 const keys=new Set(prior?.paperRefs||[]);
 const rows=[...result.rows];
 // Saved summaries remain accessible even if their papers no longer match current filters.
 if(prior)for(const key of keys)if(!rows.some(r=>r.key===key)){
  const p=D.items.find(p=>RDCore.ref(p)===key);rows.push({key,title:p?.title||D.db.notes[key]?.metadata?.title||key});
 }
 const opts=fields.map(f=>[f.id,f.rd19Display?.label||f.name]);
 if(prior?.field&&!opts.some(([id])=>id===prior.field))opts.push([prior.field,rd15FieldLabel(prior.field)]);
 modal("并排深度比较","COMPARE LITERATURE",`<form id="rd090-compare-form">
 ${select("比较字段","field",opts,prior?.field||fields[0]?.id||"")}
 <p class="tiny">选择 2–4 篇文献，查看同一字段的完整文本。比较结论独立保存在矩阵内，不覆盖文献笔记。</p>
 <div class="rd080-picker">${rows.map(r=>`<label class="rd080-pick"><input type="checkbox" data-compare-paper="${v(r.key)}" ${keys.has(r.key)?"checked":""}/><span>${v(r.title)}</span></label>`).join("")||'<p class="tiny">当前没有文献。</p>'}</div></form>`,
 `${btn("取消","close-modal")}${btn("开始比较","matrix-show-compare","","primary")}`);
}
function matrixCompareKey(field,refs){return JSON.stringify([field,[...refs].sort()]);}
function matrixCompareView(field,refs){
 const m=selectedMatrix(),f=RDCore.matrixFields(D.db).find(f=>f.id===field);
 const id=matrixCompareKey(field,refs),summary=(m.summaries||[]).find(s=>s.id===id);
 const map=new Map(D.items.map(p=>[RDCore.ref(p),p]));
 modal("并排比较 · "+(f?rd19MatrixLabel(field,m):summary?.fieldName||rd19MatrixLabel(field,m)),"COMPARE LITERATURE",
 `<form id="rd090-summary-form" data-field="${v(field)}" data-refs="${v(JSON.stringify(refs))}">
 <div class="rd090-compare-grid" style="grid-template-columns:repeat(${refs.length},minmax(180px,1fr))">
 ${refs.map(key=>{const p=map.get(key)||D.db.notes[key]?.metadata||{};
 return `<article class="rd090-compare-card"><h3>${v(p.title||key)}</h3><p class="tiny">${v(p.authors||"")} · ${v(p.year||"")}</p>
 <div class="rd090-compare-text">${v(RDCore.matrixValue(D.db,key,field,map.get(key)||{})||"（尚未填写）")}</div>
 <button type="button" class="link rd10-compare-link" data-action="matrix-open-note" data-key="${v(key)}">编辑原笔记 →</button></article>`;}).join("")}</div>
 ${textarea("我的比较结论","summary",summary?.text||"","记录共同点、差异、研究局限及个人启发")}</form>`,
 `${btn("重新选择","matrix-compare","","small")}${btn("保存比较结论","matrix-save-summary","","primary")}`);
 $("#modal-root .drawer")?.classList.add("rd090-wide-drawer");
}
function matrixSummaries(){
 const m=selectedMatrix(),list=m.summaries||[];
 modal("比较结论","SYNTHESIS NOTES",`<p class="tiny" data-rd-summary-list="${v(m.id)}">结论按字段和文献组合保存；矩阵筛选条件改变后仍可查阅。</p>
 ${list.map(s=>`<div class="rd090-preview"><strong>${v(rd15FieldInfo(s.field).missing?s.fieldName||s.field:rd19MatrixLabel(s.field,m))} · ${s.paperRefs.length} 篇</strong><p class="tiny">${v(s.updated||"")}</p><div class="rd-note-paragraph">${v(s.text)}</div>
 ${btn("查看比较","matrix-open-summary",`data-summary="${v(s.id)}"`,"small")}${btn("删除结论","matrix-delete-summary",`data-summary="${v(s.id)}"`,"danger small")}</div>`).join("")||'<p>暂无比较结论。</p>'}`);
}
async function matrixSaveSummary(){
 const form=$("#rd090-summary-form"),field=form.dataset.field,refs=JSON.parse(form.dataset.refs);
 const text=form.elements.namedItem("summary").value,m=selectedMatrix(),id=matrixCompareKey(field,refs);
 const f=RDCore.matrixFields(D.db).find(f=>f.id===field),old=(m.summaries||[]).find(s=>s.id===id);
 if(!text.trim())return toast("请输入比较结论；删除请在比较结论列表操作");
 m.summaries=m.summaries||[];
 const record={id,field,fieldName:f?rd19MatrixLabel(field,m):old?.fieldName||rd19MatrixLabel(field,m),paperRefs:refs,text,updated:RDCore.formatTime()};
 if(old)Object.assign(old,record);else m.summaries.push(record);
 await persist();matrixSummaries();toast("比较结论已保存");
}
function matrixStatsDialog(){
 const result=matrixResult(),stats=RDCore.matrixStats(result);
 modal("字段填写统计","FIELD COMPLETENESS",`<p class="tiny">按当前筛选后的全部文献统计，题录只读字段不计入总体填写率。</p>
 <div class="rd090-stats">${stats.fields.map(f=>`<div><strong>${v(f.name)}</strong><span>${f.filled}/${f.total}${f.readonly?" · 只读":""}</span><div class="rd090-progress-track"><div style="width:${f.total?Math.round(f.filled/f.total*100):0}%"></div></div></div>`).join("")}</div>`);
}
function summaryRows(m){
 return [["比较字段","文献标题与编号","比较结论","最近修改"],...(m.summaries||[]).map(s=>[rd15FieldInfo(s.field).missing?s.fieldName||s.field:rd19MatrixLabel(s.field,m),s.paperRefs.map(key=>{
 const p=D.items.find(p=>RDCore.ref(p)===key);return (p?.title||D.db.notes[key]?.metadata?.title||key)+" ["+key+"]";}).join("\n"),s.text,s.updated])];
}
async function matrixSummaryExport(){
 const m=selectedMatrix();if(!(m.summaries||[]).length)return toast("暂无可导出的比较结论");
 const rows=summaryRows(m),lines=["# "+m.name,""];
 for(const row of rows.slice(1))lines.push("## "+row[0],"",row[1],"",row[2],"","最近修改："+row[3],"");
 const path=await chooseFile("save","导出比较笔记",m.name.replace(/[\\/:*?"<>|]/g,"_")+"_比较结论.md","md");if(!path)return;
 await writeVerified(path,"md",lines.join("\n"));toast("比较笔记已导出");
}
async function exportMatrix(format){
 const m=selectedMatrix();if(!m)return;
 const result=matrixResult(m),stats=RDCore.matrixStats(result);
 const rows=m.transpose?[["分析字段",...result.rows.map(r=>r.title+" ["+r.key+"]")],...result.fields.map((f,i)=>[f.rd19Display?.label||f.name,...result.rows.map(r=>r.values[i])])]:
 [["文献","Zotero 文献编号",...result.fields.map(f=>f.rd19Display?.label||f.name)],...result.rows.map(r=>[r.title,r.key,...r.values])];
 const path=await chooseFile("save","导出当前矩阵（全部筛选结果）",m.name.replace(/[\\/:*?"<>|]/g,"_")+"."+format,format);if(!path)return;
 const statsRows=[["分析字段","已填","总数","填写率","类型"],...stats.fields.map((f,i)=>[result.fields[i]?.rd19Display?.label||f.name,f.filled,f.total,(f.total?Math.round(100*f.filled/f.total):0)+"%",f.readonly?"题录":"笔记"])];
 const widths=m.transpose?[matrixWidth(m,"fieldTitle",260),...result.rows.map(r=>matrixWidth(m,"paper:"+r.key))]:
 [matrixWidth(m,"paperTitle",260),130,...result.fields.map(f=>matrixWidth(m,f.id))];
 // Matrix XLSX gets a separate format profile without altering the legacy seven-sheet exporter.
 const contents=format==="xlsx"?RDXLSX.exportWorkbook([["文献矩阵",rows,{matrix:true,widths,freezeColumns:m.transpose?1:2}],["字段填写统计",statsRows,{matrix:true}],["比较结论",summaryRows(m),{matrix:true,widths:[200,380,600,180]}]]):
 RDCore.csv(rows.map(row=>row.map(val=>{const s=String(val??"");return /^\s*[=+@-]/.test(s)&&!/^[-+]?\d+(\.\d+)?$/.test(s.trim())?"'"+s:s;})));
 const bytes=await writeVerified(path,format,contents);toast(`已导出 ${result.rows.length} 篇文献 · ${bytes} 字节`);
}


let rd090Drag=null;
function matrixResizeStart(ev){
 const handle=ev.target.closest("[data-resize-key]");if(!handle||ev.button!==0||D.view!=="matrices")return;
 if($("#rd-matrix-cell-editor"))return toast("请先保存或取消正在编辑的单元格");
 const m=selectedMatrix(),table=handle.closest("table"),key=handle.dataset.resizeKey;
 const col=[...table.querySelectorAll("col[data-width-key]")].find(c=>c.dataset.widthKey===key);
 if(!col)return;
 ev.preventDefault();ev.stopPropagation();
 const width=handle.closest("th").getBoundingClientRect().width;
 rd090Resize={matrixId:m.id,key,table,col,start:ev.clientX,width,total:table.getBoundingClientRect().width,last:width};
 try{handle.setPointerCapture(ev.pointerId);}catch(_){}
}
function matrixResizeMove(ev){
 const r=rd090Resize;if(!r)return;
 const width=Math.max(110,Math.min(900,Math.round(r.width+ev.clientX-r.start)));
 r.last=width;r.col.style.width=width+"px";r.table.style.width=Math.round(r.total+width-r.width)+"px";
}
async function matrixResizeEnd(){
 const r=rd090Resize;rd090Resize=null;if(!r)return;
 const m=selectedMatrix();if(!m||m.id!==r.matrixId||Math.round(r.width)===Math.round(r.last))return;
 m.widths=m.widths||{};m.widths[r.key]=Math.round(r.last);await persist();
}
function matrixDragStart(ev){
 const handle=ev.target.closest("[data-drag-field]");
 if(!handle||ev.button!==0||D.view!=="matrices")return;
 if($("#rd-matrix-cell-editor"))return toast("请先保存或取消正在编辑的单元格");
 const m=selectedMatrix();
 rd090Drag={id:m.id,field:handle.dataset.dragField,x:ev.clientX,target:null};
 ev.preventDefault();ev.stopPropagation();
 try{handle.setPointerCapture(ev.pointerId);}catch(_){}
}
function matrixDragOver(ev){
 if(!rd090Drag)return;
 const m=selectedMatrix(),hit=document.elementFromPoint(ev.clientX,ev.clientY)?.closest("th[data-width-key]");
 all(".rd090-drop-target").forEach(th=>th.classList.remove("rd090-drop-target"));
 rd090Drag.target=null;
 if(Math.abs(ev.clientX-rd090Drag.x)<5||!hit||m.id!==rd090Drag.id)return;
 const key=hit.dataset.widthKey;
 if(key===rd090Drag.field||!m.fieldIds.includes(key))return;
 hit.classList.add("rd090-drop-target");rd090Drag.target=key;
}
async function matrixDrop(ev){
 if(!rd090Drag)return;
 matrixDragOver(ev);
 const drag=rd090Drag;rd090Drag=null;
 all(".rd090-drop-target").forEach(th=>th.classList.remove("rd090-drop-target"));
 const m=selectedMatrix();
 if(!drag.target||!m||m.id!==drag.id)return;
 const from=m.fieldIds.indexOf(drag.field),to=m.fieldIds.indexOf(drag.target);
 if(from<0||to<0||from===to)return;
 const fields=[...m.fieldIds];fields.splice(from,1);fields.splice(to,0,drag.field);
 m.fieldIds=fields;await persist();matrixRefresh();
}
function matrixSummaryDirty(){
 const form=$("#rd090-summary-form");if(!form)return false;
 const m=selectedMatrix(),id=matrixCompareKey(form.dataset.field,JSON.parse(form.dataset.refs));
 return form.elements.namedItem("summary").value!==((m?.summaries||[]).find(s=>s.id===id)?.text||"");
}

async function exportNoteMarkdown(key){
 const n=RDCore.normalizeNote(D.db.notes[key]),p=D.items.find(p=>RDCore.ref(p)===key)||n.metadata||{};
 const lines=["# "+(p.title||key),"",`${p.authors||""} · ${p.year||""} · ${p.journal||""}`,"",
  "Zotero 文献编号："+key,p.doi?"DOI: https://doi.org/"+p.doi:"","",
  "## 自由笔记","",n.freeText||"",""];
 for(const [k,label] of RDCore.ANALYSIS_FIELDS)if(n.analysis[k])lines.push("## "+label,"",n.analysis[k],"");
 for(const [k,val] of Object.entries(n.custom))if(String(val??"").trim())lines.push("## "+(D.db.fields.find(f=>f.id===k)?.name||k),"",String(val),"");
 if(n.excerpts.length){lines.push("## 原文摘录","");for(const ex of n.excerpts)lines.push("> "+String(ex.text||"").replace(/\n/g,"\n> "),"",`页码：${ex.page||"未知"}`,ex.comment?"批语："+ex.comment:"","");}
 for(const [id,sn] of Object.entries(D.db.sectionNotes||{}))if(id.endsWith("|"+key)){
  const sec=id.slice(0,id.indexOf("|"));lines.push("## "+RDCore.sectionPath(D.db,sec),"",sn.text||"","");
  for(const [k,val] of Object.entries(sn.values||{}))if(val)lines.push("### "+(D.db.sections.find(s=>s.id===sec)?.fields?.find(f=>f.id===k)?.name||k),"",String(val),"");
 }
 const path=await chooseFile("save","导出 Markdown 笔记","智研_"+key.replace(":","_")+".md","md");if(!path)return;
 await writeVerified(path,"md",lines.join("\n"));toast("Markdown 笔记已导出");
}

function settings(){
 return `${header('PREFERENCES & MAINTENANCE','设置',
  '本地研究数据与维护。')}
  ${backupPanel()}
  ${trashPanel()}
  <section class="rd-export-status" style="margin-top:14px">
   <h3>关于插件</h3>
   <p>智研 Research Desk v0.10.2 — 独立文献分析工作台。</p>
   <p class="tiny">研究数据文件：Zotero 配置目录 / researchdesk-research-data.json（schema 6）。删除项目、章节、分类与文献笔记都会先进入回收站，可在上面还原或彻底删除。</p>
  </section>`;
}

function modal(title,description,body,footer=""){
 mountHTML($("#modal-root"), `<div class="overlay" data-action="backdrop">
  <div class="drawer rd20-dialog" role="dialog" aria-modal="true" aria-label="${v(title)}"><div class="drawer-heading"><div><h2>${v(title)}</h2></div>
    <button class="close" data-action="close-modal" type="button" aria-label="关闭">×</button></div>
    ${rdUndoMarkup()}
    <div class="drawer-main">${body}</div><div class="drawer-footer">${footer||`${btn("取消","close-modal")}`}</div></div></div>`);
 const dialog=$("#modal-root .rd20-dialog");
 if(dialog?.querySelector("#rd17-raw,#rd17-rows,#rd18-link-form,#rd090-summary-form,#rd-matrix-form"))dialog.classList.add("rd20-dialog-wide");
 rdUndoSync();
}
async function closeModal(){
 if(rd17Busy||rd18Busy)return false;
 if(matrixSummaryDirty()&&!await rdConfirm("比较结论尚未保存，放弃修改？"))return false;
 rd090Pending=null;rd17Import=null;rd18Picker=null;
 if($("#paper-form"))await savePaper();
 if($("#section-note-form"))await saveSectionNote();
 $("#modal-root").replaceChildren();
 D.current=rd16Session?.key||null;D.currentSectionNote=null;
 if(rd16Session)rd16UpdateSections();
 if(["home","library","notes","workspace"].includes(D.view))render();
 await rdDeliverQueuedExcerpt();return true;
}
function input(label,name,value="",hint=""){
 return `<div class="field"><label for="form-${v(name)}">${v(label)}</label><input class="input" id="form-${v(name)}" name="${v(name)}" value="${v(value)}" placeholder="${v(hint)}"/></div>`;
}
function textarea(label,name,value="",hint=""){
 return `<div class="field"><label for="form-${v(name)}">${v(label)}</label><textarea class="textarea" id="form-${v(name)}" name="${v(name)}" placeholder="${v(hint)}">${v(value)}</textarea></div>`;
}
function select(label,name,options,selected=""){
 return `<div class="field"><label for="form-${v(name)}">${v(label)}</label><select class="select" id="form-${v(name)}" name="${v(name)}" style="width:100%">
 ${options.map(([a,b])=>`<option value="${v(a)}" ${a===selected?"selected":""}>${v(b)}</option>`).join("")}
 </select></div>`;
}
function assignment(name,entries,assigned){
 if(!entries.length)return `<div class="callout-light">还没有创建${name}。你可以先不分类，之后再关联。</div>`;
 return `<div class="tags-options">${entries.map(x=>`<label class="checkbox-pill ${assigned.includes(x.id)?"checked":""}">
   <input type="checkbox" data-link="${name==="分类"?"categoryIds":name==="章节"?"chapterIds":"projectIds"}"
    value="${v(x.id)}" ${assigned.includes(x.id)?"checked":""}/>${v(x.name)}</label>`).join("")}</div>`;
}

function rd16Paper(key){
 return D.items.find(p=>RDCore.ref(p)===key)||D.db.notes[key]?.metadata||null;
}
function rd16RememberOrigin(){
 const host=$("#rd-content"),selectors=["#rd-content",".rd092-split",...rd092ScrollSelectors,".rd-note-detail",".rd080-matrix-scroll",".library-results-panel",".section-content",".rd21-note-body",".rd21-library-scroll"];
 return {view:D.view,scroll:selectors.map(sel=>{const el=$(sel);return [sel,el?.scrollTop||0,el?.scrollLeft||0];}),
 folds:[...host.querySelectorAll("details[id]")].map(el=>[el.id,el.open])};
}
function rd16RestoreOrigin(origin){
 if(!origin)return;
 for(const [id,open] of origin.folds){const el=document.getElementById(id);if(el?.localName==="details")el.open=open;}
 for(const [sel,y,x] of origin.scroll){const el=$(sel);if(el){el.scrollTop=y;el.scrollLeft=x;}}
}
function rd16Signature(form=$("#paper-form")){
 if(!form)return "";
 return JSON.stringify([...form.querySelectorAll("input,select,textarea")].map(el=>[el.name,el.dataset.analysis||el.dataset.custom||el.dataset.link||"",el.value,el.type==="checkbox"||el.type==="radio"?el.checked:null]));
}
function rd16SectionPanel(key){
 const links=D.db.sections.filter(sec=>(D.db.sectionPapers[sec.id]||[]).includes(key));
 const rows=links.map(sec=>{
   const pr=D.db.projects.find(x=>x.id===sec.projectId),n=RDCore.sectionNote(D.db,sec.id,key);
   const filled=!!(n.text||Object.values(n.values||{}).some(Boolean));
   return `<div class="rd16-section-row"><div><strong>${v(RDCore.sectionPath(D.db,sec.id)||sec.name)}</strong><p class="tiny">${v(pr?.name||"论文项目")}${sec.archived||pr?.archived?" · 已归档":""}${filled?" · 已有小节笔记":""}</p></div>
   <div class="rd18-section-actions">${btn("编辑小节笔记","open-section-note",`data-section="${v(sec.id)}" data-key="${v(key)}"`,"small")}${btn("解除关联","rd18-unlink",`data-section="${v(sec.id)}" data-key="${v(key)}"`,"quiet small")}</div></div>`;
 }).join("");
 return `<div class="rd16-section-head"><div><h3>关联章节（${links.length}）</h3><p class="tiny">为当前文献记录在论文各小节中的具体用途。</p></div>${btn("＋ 关联章节","link-from-paper",`data-key="${v(key)}"`,"primary small")}</div>
 ${rows||'<div class="rd16-empty">尚未关联章节。可以将当前文献加入一个或多个论文小节。</div>'}`;
}
// v0.9.10.0: intelligent import of existing Markdown / JSON notes.
let rd17Import=null,rd17Busy=false;
function rd17Context(){
 const draft=collectPaper();
 if(!draft||!rd16Session||draft.key!==rd16Session.key)throw Error("请先打开文献分析工作台。");
 const fields=rd14ActiveEntries(draft.n);
 if(!fields.length)throw Error("请先选择包含分析条目的笔记模板。");
 return {key:draft.key,session:rd16Session,fields,note:draft.n,
   signature:rd16Signature(),stored:JSON.stringify(D.db.notes[draft.key]??null),
   template:JSON.stringify(fields)};
}
function rd17Check(ctx){
 const now=rd17Context();
 if(now.key!==ctx.key||now.session!==ctx.session||now.signature!==ctx.signature||now.stored!==ctx.stored||now.template!==ctx.template)
   throw Error("文献、模板或笔记已发生变化。为保护数据，请重新打开导入并预览。");
}
function rd17Paste(){
 const st=rd17Import;if(!st)return;
 const template=D.db.templates.find(t=>t.id===st.ctx.note.templateId);
 modal("智能导入笔记","SMART NOTE IMPORT",`<div class="notice">当前模板：${v(template?.name||"未命名模板")} · ${st.ctx.fields.length} 个条目。仅写入当前文献；解析与匹配均在本地完成。</div>
 <div class="field"><label for="rd17-format">内容格式</label><select id="rd17-format" class="select">
 ${[["auto","自动识别"],["markdown","Markdown"],["json","JSON"]].map(([id,name])=>`<option value="${id}" ${st.format===id?"selected":""}>${name}</option>`).join("")}</select></div>
 <div class="field"><label for="rd17-raw">粘贴完整笔记</label><textarea id="rd17-raw" class="textarea rd17-source" spellcheck="false" placeholder="Markdown：## 研究问题&#10;笔记内容…&#10;&#10;JSON：使用模板条目名称或字段 ID 作为键">${v(st.raw)}</textarea></div>
 <p class="tiny">支持 Markdown 标题、加粗字段名与 JSON 对象。未识别的区块会保留在预览中供手动映射；空内容不会清空已有笔记。确认之前不会写入导入内容。</p>`,
 btn("取消","close-modal")+btn("解析并预览","rd17-preview","","primary"));
 $("#rd17-raw")?.focus();
}
async function rd17Open(){
 if(rd17Busy)return;
 await savePaper();
 rd17Import={ctx:rd17Context(),raw:"",format:"auto",rows:[],detected:""};
 rd17Paste();
}
function rd17Parse(){
 const st=rd17Import;if(!st)return;
 rd17Check(st.ctx);
 st.raw=$("#rd17-raw")?.value||"";st.format=$("#rd17-format")?.value||"auto";
 const parsed=RDNoteImport.parse(st.raw,st.ctx.fields,st.format);
 st.detected=parsed.format;st.rows=RDNoteImport.initial(parsed.rows,st.ctx.fields,st.ctx.note);
 rd17Preview();
}
function rd17Preview(){
 const st=rd17Import;if(!st)return;
 modal("导入预览","IMPORT PREVIEW",`<div class="notice">格式：${st.detected==="json"?"JSON":"Markdown"}。仅修改所选模板字段；确认后保存一个可恢复的导入前版本。</div>
 <div class="rd17-toolbar"><div class="field"><label for="rd17-policy">批量写入方式</label><select class="select" id="rd17-policy"><option value="">逐项设置</option><option value="fill">仅填充空白（保留原内容）</option><option value="append">追加到已有内容</option><option value="replace">替换已有内容</option><option value="skip">全部跳过</option></select></div>
 <button class="button small secondary" type="button" data-action="rd17-policy">应用到已匹配条目</button></div>
 <p class="tiny">默认只填充空白。可手动修改目标字段和写入方式；重复目标、无效日期、数字或下拉选项会阻止确认。</p>
 <p id="rd17-summary" class="rd17-summary" aria-live="polite"></p><div id="rd17-rows"></div>`,
 btn("返回修改","rd17-back")+btn("取消","close-modal")+btn("确认导入","rd17-confirm",'id="rd17-confirm"',"primary"));
 rd17Paint();
}
function rd17Paint(){
 const st=rd17Import,host=$("#rd17-rows");if(!st||!host)return;
 const p=RDNoteImport.plan(st.rows,st.ctx.fields,st.ctx.note),writes=p.filter(r=>r.status==="write").length,errors=p.filter(r=>r.status==="error").length,
  unresolved=p.filter(r=>!r.target&&r.value.trim()).length;
 $("#rd17-summary").textContent=`共 ${p.length} 个区块 · 将写入 ${writes} 项 · 未映射 ${unresolved} 项 · ${errors} 项需处理`;
 const action=$("#rd17-confirm");action.disabled=!writes||!!errors;action.textContent=`确认导入 ${writes} 项`;
 const active=document.activeElement,focusKey=active?.dataset?.rd17Target??active?.dataset?.rd17Action,focusAttr=active?.hasAttribute?.("data-rd17-target")?"data-rd17-target":"data-rd17-action";
 const main=host.closest(".drawer-main"),scroll=main?.scrollTop||0;
 mountHTML(host,p.map((r,i)=>{
   const options=[["","不映射"],...st.ctx.fields.map(f=>[f.id,f.name+(st.ctx.fields.filter(x=>x.name===f.name).length>1?" · "+f.id:"")])];
   const f=st.ctx.fields.find(f=>f.id===r.target);
   const preview=(title,text,cls)=>`<div class="rd17-preview-block"><div class="tiny">${title}</div><div class="rd17-value ${cls||""}">${v(text||"（空）")}</div></div>`;
   return `<section class="rd17-row ${r.status==="error"?"rd17-error":""}"><div class="rd17-row-head"><strong>${i+1}. ${v(r.name||"无标题区块")}</strong><span class="tiny">${v(r.duplicate?"重复匹配，需确认":r.reason)}</span></div>
   <div class="rd17-mapping"><label>目标字段<select class="select" data-rd17-target="${i}">${options.map(([id,name])=>`<option value="${v(id)}" ${id===r.target?"selected":""}>${v(name)}</option>`).join("")}</select></label>
   <label>写入方式<select class="select" data-rd17-action="${i}" ${!f?"disabled":""}>${[["skip","跳过"],["fill","仅填充空白"],["append","追加"],["replace","替换"]].map(([id,name])=>`<option value="${id}" ${id===r.action?"selected":""}>${name}</option>`).join("")}</select></label></div>
   <div class="rd17-status ${r.status}">${v(r.message)}</div>
   ${preview("粘贴内容",r.value,"")}${f?preview("已有内容",r.old,"rd17-old"):""}${r.status==="write"?preview("导入后内容",r.next,"rd17-next"):""}</section>`;
 }).join(""));
 if(main)main.scrollTop=scroll;
 if(focusKey!==undefined)host.querySelector(`[${focusAttr}="${focusKey}"]`)?.focus({preventScroll:true});
}
function rd17Change(el){
 const st=rd17Import;if(!st)return;
 if(el.hasAttribute("data-rd17-target")){
   const r=st.rows[Number(el.dataset.rd17Target)];if(!r)return;
   r.target=el.value;
   const f=st.ctx.fields.find(x=>x.id===r.target);
   r.action=f&&r.value.trim()&&!RDNoteImport.valueOf(st.ctx.note,f).trim()?"fill":"skip";
 }else if(el.hasAttribute("data-rd17-action")){
   const r=st.rows[Number(el.dataset.rd17Action)];if(!r)return;r.action=el.value;
 }else return;
 rd17Paint();
}
function rd17Policy(){
 const st=rd17Import,mode=$("#rd17-policy")?.value;if(!st||!["fill","append","replace","skip"].includes(mode))return;
 for(const r of st.rows)if(r.target)r.action=r.value.trim()?mode:"skip";
 rd17Paint();
}
async function rd17Commit(){
 const st=rd17Import;if(!st||rd17Busy)return;
 rd17Check(st.ctx);
 const plan=RDNoteImport.plan(st.rows,st.ctx.fields,st.ctx.note);
 const writes=plan.filter(r=>r.status==="write");
 if(!writes.length||plan.some(r=>r.status==="error"))throw Error("没有可写入条目，或仍有冲突未处理。");
 const key=st.ctx.key,form=$("#paper-form"),root=$("#modal-root"),original=D.db.notes[key];
 // Stage in a separate note map: the live note is unchanged until protected disk write succeeds.
 const staged={...D.db,notes:{...D.db.notes}};
 if(!original)staged.notes[key]=RDCore.clone(st.ctx.note);
 const draft=RDNoteImport.apply(st.ctx.note,plan,st.ctx.fields);
 if(!RDCore.updateNote(staged,key,draft))throw Error("没有需要写入的变化。");
 rd17Busy=true;form.inert=true;root.inert=true;
 try{
   await persist({tag:"note-import",protectHistory:true},staged);
   D.db.notes[key]=staged.notes[key];
   try{RDCore.updateIndexForKey(D.db,key,D.items.find(x=>RDCore.ref(x)===key));}catch(_){}
   root.replaceChildren();rd17Import=null;
   if(rd16Session===st.ctx.session){rd16MountAnalysis();rd16Progress();$("#edit-feedback").textContent="✓ 已导入并保存";}
   refreshNoteRow(key);render();toast(`已导入 ${writes.length} 个字段，可在历史版本中恢复。`);
 }finally{rd17Busy=false;if(form.isConnected)form.inert=false;root.inert=false;}
 await rdDeliverQueuedExcerpt();
}

function rd16AnalysisMarkup(key){
 const p=rd16Paper(key),n=rd14NoteForEdit(key);
 const live=D.items.some(p=>RDCore.ref(p)===key);
 const entries=rd14ActiveEntries(n);
 const tab=rd16Session?.tab||"analysis",focusMode=rd16Session?.editorMode!=="continuous";
 const field=rd16Session?.field&&entries.some(f=>f.id===rd16Session.field)?rd16Session.field:entries[0]?.id||"";
 if(rd16Session)rd16Session.field=field;
 const filled=entries.filter(f=>String(rd14EntryValue(n,f)??"").trim()).length;
 const links=D.db.sections.filter(sec=>(D.db.sectionPapers[sec.id]||[]).includes(key));
 const originLabel=titles()[rd16Session?.origin?.view]||"原页面";
 const tabButton=(id,label)=>`<button type="button" class="button small rd16-tab ${tab===id?"primary":""}" data-action="rd16-tab" data-id="${id}" role="tab" aria-selected="${tab===id}" aria-controls="rd16-panel-${id}">${v(label)}</button>`;
 const nav=entries.map((f,i)=>`<button type="button" class="rd16-field-nav ${field===f.id?"active":""}" data-action="rd16-jump" data-id="${v(f.id)}" aria-current="${field===f.id?"true":"false"}" title="${v(f.name)}"><span class="rd16-field-index">${String(i+1).padStart(2,"0")}</span><span class="rd16-field-name">${v(f.name)}</span><span class="rd16-field-done" aria-label="${String(rd14EntryValue(n,f)??"").trim()?"已填写":"待填写"}">${String(rd14EntryValue(n,f)??"").trim()?"✓":"○"}</span></button>`).join("");
 const fields=entries.map((f,i)=>`<section class="rd16-entry" data-rd16-field="${v(f.id)}" ${focusMode&&f.id!==field?"hidden":""}>
 <label for="rd16-field-${i}"><span class="rd16-entry-index">${String(i+1).padStart(2,"0")}</span>${v(f.name)}</label>
 ${rdFieldControl(f,rd14EntryValue(n,f),f.kind==="analysis"?"data-analysis":"data-custom",f.key).replace(/^(<textarea|<input|<select)/,`$1 id="rd16-field-${i}"`)}
 </section>`).join("");
 return `<article class="rd16-analysis" aria-label="文献分析工作台">
 <form id="paper-form" data-key="${v(key)}" class="rd16-form">
 <header class="rd16-head">
 <div class="rd16-head-top">${btn("← 返回"+originLabel,"rd16-back","","small")}<div class="rd16-paper-actions">
 ${rd092More("更多",btn("添加摘录","add-excerpt",`data-key="${v(key)}"`,"small")+btn("复制参考信息","copy-citation",`data-key="${v(key)}"`,"small")+(D.db.notes[key]?btn("历史版本","note-history",`data-key="${v(key)}"`,"small")+btn("导出 Markdown","export-note-md",`data-key="${v(key)}"`,"small"):""))}
 </div></div>
 <h1 class="rd16-paper-title">${v(p?.title||"(Zotero 未填写题名)")}</h1>
 <p class="rd16-paper-meta">${v([p?.authors||"作者未知",p?.year||"年份未知",p?.journal||p?.libraryName].filter(Boolean).join(" · "))}</p>
 <div class="rd16-reading-row">
 ${select("阅读状态","status",[["","不设置"],["待读","待读"],["阅读中","阅读中"],["已精读","已精读"]],n.status)}
 ${select("阅读优先级","priority",[["","不设置"],["普通","普通"],["重点","重点"],["必读","必读"]],n.priority)}
 <button type="button" class="rd18-meta-toggle" id="rd18-meta-toggle" data-action="rd18-toggle-meta" aria-controls="rd18-meta-panel" aria-expanded="${!!rd16Session?.metaOpen}"><span class="rd18-meta-chevron">${rdIcon(rd16Session?.metaOpen?"down":"chevron")}</span>题录详情与标签</button>
 </div>
 <div id="rd18-meta-panel" class="rd18-meta-panel" ${rd16Session?.metaOpen?"":"hidden"}>
   <div class="rd18-meta-item"><span class="rd18-meta-label">Zotero Key</span><span class="rd18-meta-value" title="${v(key)}">${v(key)}</span></div>
   <div class="rd18-meta-item"><span class="rd18-meta-label">DOI</span><span class="rd18-meta-value" title="${v(p?.doi||"")}">${v(p?.doi||"—")}</span></div>
   <div class="rd18-meta-tags">${input("个人标签（可不填）","tags",n.tags,"不改变 Zotero 原生标签")}</div>
 </div></header>
 <div class="rd16-tabs" role="tablist" aria-label="文献分析栏目">${tabButton("analysis","模板分析")}${tabButton("free","自由笔记")}${tabButton("section","关联章节（"+links.length+"）")}</div>
 <section class="rd16-tab-panel rd16-analysis-panel" id="rd16-panel-analysis" role="tabpanel" ${tab!=="analysis"?"hidden":""}>
 <div class="rd16-template-bar"><div class="rd16-template-control">${rdTemplateSelect(n)}</div>${entries.length?btn("智能导入笔记","rd17-open","","primary small"):""}<div class="rd16-progress-box"><div class="rd16-progress-text"><span>填写进度</span><strong id="rd16-progress-count">${filled} / ${entries.length} 项</strong></div><div class="rd16-progress-track" role="progressbar" aria-label="模板填写进度" aria-valuemin="0" aria-valuemax="${entries.length||1}" aria-valuenow="${filled}"><i style="width:${entries.length?filled/entries.length*100:0}%"></i></div></div></div>
 ${entries.length?`<div class="rd16-analysis-grid"><aside class="rd16-field-sidebar"><div class="rd16-sidebar-head"><strong>分析条目</strong><span class="tiny">${entries.length} 项</span></div><div class="rd16-field-list">${nav}</div></aside>
 <div class="rd21-editor-pane ${focusMode?"rd21-focus-mode":"rd21-continuous-mode"}">
 <div class="rd21-editor-tools" role="toolbar" aria-label="条目编辑工具">
 <span id="rd21-field-position" class="tiny"></span><div class="rd21-editor-actions">
 ${btn("‹ 上一项","rd21-prev",'id="rd21-prev" aria-label="上一分析条目"',"quiet small")}
 ${btn("下一项 ›","rd21-next",'id="rd21-next" aria-label="下一分析条目"',"quiet small")}
 ${btn(focusMode?"连续浏览":"单条编辑","rd21-editor-mode",`id="rd21-editor-mode" aria-pressed="${!focusMode}" title="切换条目编辑方式"`,"small")}
 </div></div>
 <div class="rd16-editor-scroll" tabindex="0" aria-label="模板分析编辑区">${fields}<div class="rd21-historical">${rd14RenderHistory(n)}</div></div></div></div>`:
 `<div class="rd16-editor-scroll rd16-no-fields"><div class="rd16-empty"><h3>选择笔记模板，开始研究分析</h3><p>条目按所选模板显示。也可以直接记录自由笔记。</p>${btn("管理模板","rd16-manage-templates","","small")}</div>${rd14RenderHistory(n)}</div>`}
 </section>
 <section class="rd16-tab-panel rd16-secondary-panel" id="rd16-panel-free" role="tabpanel" ${tab!=="free"?"hidden":""}>
 <h3>我的自由笔记</h3><p class="tiny">记录个人判断、阅读感悟及补充内容；完整精读笔记可以继续保存在 Better Notes 中。</p>
 ${textarea("阅读记录","freeText",n.freeText,"记录研究想法、补充说明或 Markdown 笔记…")}
 </section>
 <section class="rd16-tab-panel rd16-secondary-panel" id="rd16-panel-section" role="tabpanel" ${tab!=="section"?"hidden":""}>
 <div id="rd16-section-links">${rd16SectionPanel(key)}</div>
 ${(n.categoryIds.length||n.chapterIds.length||n.projectIds.length)?`<details class="note-optional"><summary>旧版分类与章节关联（迁移保留）</summary><div class="note-optional-content">
 <div class="field"><label>旧版分类</label>${assignment("分类",D.db.categories,n.categoryIds)}</div>
 <div class="field"><label>旧版项目</label>${assignment("项目",D.db.projects,n.projectIds)}</div>
 <div class="field"><label>旧版章节</label>${assignment("章节",D.db.chapters,n.chapterIds)}</div></div></details>`:""}
 </section>
 <footer class="rd16-footer"><span id="edit-feedback" class="tiny" aria-live="polite">输入后自动保存 · Ctrl/⌘+S</span><div class="rd16-footer-actions">${btn("保存笔记","save-paper","","primary small")}</div></footer>
 </form></article>`;
}
function rd16MountAnalysis(){
 const host=$("#rd-content");if(!rd16Session||!host)return;
 mountHTML(host,rd16AnalysisMarkup(rd16Session.key));
 const form=$("#paper-form");form.rd16SavedSignature=rd16Signature(form);
 const scroll=$(".rd16-editor-scroll");
 rd21EditorSync();
 if(scroll&&rd16Session.tab==="analysis"&&rd16Session.editorMode==="continuous")scroll.scrollTop=rd16Session.scroll||0;
 if(scroll)scroll.addEventListener("scroll",()=>{
   if(!rd16Session||rd16Session.editorMode!=="continuous"||!scroll.isConnected||scroll.closest("[hidden]"))return;
   rd16Session.scroll=scroll.scrollTop;
   if(rd16Session.programScrollTop!==undefined){
     const expected=rd16Session.programScrollTop;delete rd16Session.programScrollTop;
     if(Math.abs(scroll.scrollTop-expected)<1)return;
   }
   const visible=[...scroll.querySelectorAll("[data-rd16-field]")].filter(el=>el.getBoundingClientRect().bottom>scroll.getBoundingClientRect().top+20);
   if(visible.length)rd16MarkField(visible[0].dataset.rd16Field);
 },{passive:true});
}

function rd16MarkField(id){
 if(!rd16Session)return;
 rd16Session.field=id;
 for(const b of all(".rd16-field-nav")){const on=b.dataset.id===id;b.classList.toggle("active",on);b.setAttribute("aria-current",String(on));}
 rd21EditorSync(false);
}
function rd21EditorSync(visibility=true){
 const session=rd16Session;if(!session)return;
 const fields=all("[data-rd16-field]"),i=fields.findIndex(el=>el.dataset.rd16Field===session.field),focus=session.editorMode!=="continuous";
 const pane=$(".rd21-editor-pane");
 if(pane){pane.classList.toggle("rd21-focus-mode",focus);pane.classList.toggle("rd21-continuous-mode",!focus);}
 if(visibility)for(const field of fields)field.hidden=focus&&field.dataset.rd16Field!==session.field;
 const position=$("#rd21-field-position");if(position)position.textContent=fields.length?(Math.max(0,i)+1)+" / "+fields.length+" 项 · "+(focus?"单条编辑":"连续浏览"):"";
 const prev=$("#rd21-prev"),next=$("#rd21-next"),mode=$("#rd21-editor-mode");
 if(prev)prev.disabled=i<=0;if(next)next.disabled=i<0||i>=fields.length-1;
 if(mode){mode.textContent=focus?"连续浏览":"单条编辑";mode.setAttribute("aria-pressed",String(!focus));}
}
function rd21StepField(dir){
 if(!rd16Session)return;
 const fields=all("[data-rd16-field]"),index=fields.findIndex(el=>el.dataset.rd16Field===rd16Session.field);
 const target=fields[index+dir];if(target)rd16Jump(target.dataset.rd16Field);
}
function rd21ToggleEditor(){
 if(!rd16Session)return;
 rd16Session.editorMode=rd16Session.editorMode==="continuous"?"focus":"continuous";
 rd21EditorSync();
 rd16Jump(rd16Session.field,false);
}

function rd16Jump(id,focusInput=true){
 const scroll=$(".rd16-editor-scroll"),el=all("[data-rd16-field]").find(x=>x.dataset.rd16Field===id);
 if(!scroll||!el||!rd16Session)return;
 rd16MarkField(id);
 rd21EditorSync();
 if(rd16Session.editorMode==="continuous"){
   scroll.scrollTop+=el.getBoundingClientRect().top-scroll.getBoundingClientRect().top-12;
   rd16Session.scroll=scroll.scrollTop;rd16Session.programScrollTop=scroll.scrollTop;
 }else{delete rd16Session.programScrollTop;scroll.scrollTop=0;}
 const nav=all(".rd16-field-nav").find(b=>b.dataset.id===id),list=$(".rd16-field-list");
 if(nav&&list){
   const a=nav.getBoundingClientRect(),b=list.getBoundingClientRect();
   if(a.top<b.top)list.scrollTop-=b.top-a.top;
   else if(a.bottom>b.bottom)list.scrollTop+=a.bottom-b.bottom;
 }
 if(focusInput)el.querySelector("textarea,input,select")?.focus({preventScroll:true});
}

function rd16Progress(){
 const form=$("#paper-form");if(!rd16Session||!form)return;
 const fields=[...form.querySelectorAll("[data-rd16-field]")],filled=new Set(fields.filter(el=>String(el.querySelector("textarea,input,select")?.value??"").trim()).map(el=>el.dataset.rd16Field));
 const count=$("#rd16-progress-count"),track=$(".rd16-progress-track");
 if(count)count.textContent=filled.size+" / "+fields.length+" 项";
 if(track){track.setAttribute("aria-valuenow",String(filled.size));track.firstElementChild.style.width=(fields.length?100*filled.size/fields.length:0)+"%";}
 for(const b of all(".rd16-field-nav")){
   const done=filled.has(b.dataset.id),mark=b.querySelector(".rd16-field-done");
   if(mark){mark.textContent=done?"✓":"○";mark.setAttribute("aria-label",done?"已填写":"待填写");}
 }
}
function rd16Tab(id){
 if(!rd16Session||!["analysis","free","section"].includes(id))return;
 rd16Session.tab=id;
 for(const b of all(".rd16-tab")){const active=b.dataset.id===id;b.classList.toggle("primary",active);b.setAttribute("aria-selected",String(active));}
 for(const panel of all(".rd16-tab-panel"))panel.hidden=panel.id!=="rd16-panel-"+id;
 if(id==="analysis"){rd21EditorSync();const scroll=$(".rd16-editor-scroll");if(scroll)scroll.scrollTop=rd16Session.editorMode==="continuous"?rd16Session.scroll||0:0;}
}
function rd16UpdateSections(){
 if(!rd16Session||!$("#rd16-section-links"))return;
 patchHTML($("#rd16-section-links"),rd16SectionPanel(rd16Session.key));
 const count=D.db.sections.filter(s=>(D.db.sectionPapers[s.id]||[]).includes(rd16Session.key)).length;
 const b=$('.rd16-tab[data-id="section"]');if(b)b.textContent="关联章节（"+count+"）";
}

async function rd16Leave(){
 const session=rd16Session;
 if(!session||session.leaving)return;
 session.leaving=true;
 try{
   if($("#section-note-form"))await saveSectionNote();
   if($("#paper-form"))await savePaper();
   if(rd16Session!==session)return;
   const origin=session.origin;
   rd16Session=null;D.current=null;D.currentSectionNote=null;D.inlineEdit="";
   $("#modal-root").replaceChildren();
   navigate(origin.view,true);rd16RestoreOrigin(origin);
   await rdDeliverQueuedExcerpt();
 }finally{session.leaving=false;}
}

function noteEditor(refKey){
 if(!rd16Paper(refKey))return toast("Zotero 中未找到这条文献，请刷新文献库。");
 const origin=rd16Session?.origin||rd16RememberOrigin();
 rd11CloseMenu();$("#modal-root").replaceChildren();
 if(rd16Session?.key===refKey&&$("#paper-form")?.dataset.key===refKey){rd16Tab("analysis");rd16UpdateSections();return;}
 D.current=refKey;D.inlineEdit="";
 rd16Session={key:refKey,origin,tab:"analysis",field:"",scroll:0,editorMode:"focus"};
 D.view="analysis";render();
}

function collectPaper(){
 const form=$("#paper-form");if(!form)return null;
 const p=D.items.find(x=>RDCore.ref(x)===form.dataset.key);
  let n=RDCore.normalizeNote(D.db.notes[form.dataset.key]);
  if(p)n.metadata={title:p.title||"",authors:p.authors||"",year:p.year||"",journal:p.journal||"",doi:p.doi||""};
 for(const field of ["status","priority","tags","freeText","templateId"])
   n[field]=form.elements.namedItem(field)?.value||"";
 for(const key of ["categoryIds","chapterIds","projectIds"]){
   if(all(`[data-link="${key}"]`).length)n[key]=all(`[data-link="${key}"]:checked`).map(x=>x.value);
 }
 form.querySelectorAll("[data-analysis]").forEach(x=>{n.analysis[x.dataset.analysis]=x.value});
 form.querySelectorAll("[data-custom]").forEach(x=>{n.custom[x.dataset.custom]=x.value});
 n.updated=RDCore.formatTime();
 return {key:form.dataset.key,n};
}
async function savePaper(){
 if(rd17Busy||rd18Busy)return;
 if(editTimer){clearTimeout(editTimer);editTimer=null;}
 const form=$("#paper-form");if(!form)return;
 const signature=rd16Signature(form);
 if(rd16Session&&form.rd16SavedSignature===signature&&!rdSaveFailed)return;
 const draft=collectPaper();if(!draft)return;
  if(RDCore.updateNote(D.db,draft.key,draft.n)||rdSaveFailed){
   await persist();
   // 增量更新搜索索引
   try{const p=D.items.find(x=>RDCore.ref(x)===draft.key);RDCore.updateIndexForKey(D.db,draft.key,p);}catch(_){}
 }
 refreshNoteRow(draft.key);
 if(form.isConnected)form.rd16SavedSignature=signature;
 const feedback=$("#edit-feedback");if(feedback&&form.isConnected)feedback.textContent=rd16Signature(form)===signature?"✓ 已保存":"正在编辑…";
}
function schedulePaperSave(){
 if(!$("#paper-form"))return;
 let f=$("#edit-feedback");if(f)f.textContent="正在编辑…";
 clearTimeout(editTimer);editTimer=setTimeout(()=>{savePaper().catch(e=>toast(e.message));},650);
}
function entityEditor(kind,id=null){
 const labels={categories:"分类",projects:"研究项目",chapters:"章节"};
 const current=D.db[kind].find(x=>x.id===id)||{name:"",parentId:"",description:""};
 const parents=D.db[kind].filter(x=>x.id!==id);
 const choicesParent=[["","顶层（无上级）"],...parents.map(x=>[x.id,x.name])];
 const body=`<form id="entity-form" data-kind="${kind}" data-id="${v(id||"")}">
 ${input(labels[kind]+"名称","name",current.name,"名称由你自行决定")}
 ${kind!=="projects"?select("上级"+labels[kind],"parentId",choicesParent,current.parentId):textarea("项目说明（可留空）","description",current.description||"")}
 </form>`;
 modal(id?"编辑"+labels[kind]:"新建"+labels[kind],"CUSTOM ORGANIZATION",body,
 `<span class="tiny">只有名称用于辨认；文献归属始终可以为空。</span>${btn("取消","close-modal")}${btn("保存","save-entity",'',"primary")}`);
}
function isDescendant(records,possibleAncestor,nodeID){
 let parent=records.find(x=>x.id===possibleAncestor)?.parentId;
 let visited=new Set();
 while(parent&&!visited.has(parent)){if(parent===nodeID)return true;visited.add(parent);parent=records.find(x=>x.id===parent)?.parentId;}
 return false;
}
async function saveEntity(){
 const form=$("#entity-form");if(!form)return;
 const kind=form.dataset.kind,id=form.dataset.id;
 const name=form.elements.namedItem("name").value.trim();
 if(!name)return toast("请给分类、章节或项目取一个名称。");
 let parentId=form.elements.namedItem("parentId")?.value||"";
 if(id && (parentId===id||isDescendant(D.db[kind],parentId,id)))return toast("不能将条目移动到自己的子节点下面。");
 const current=D.db[kind].find(x=>x.id===id);
 if(current){current.name=name;current.parentId=parentId;current.description=form.elements.namedItem("description")?.value||"";}
 else{D.db[kind].push({id:RDCore.uid(),name,parentId,description:form.elements.namedItem("description")?.value||""});}
 await persist();$("#modal-root").replaceChildren();render();toast("已保存");
}
// v0.5: reversible deletion. Removed objects (and their note references) are
// stored whole in D.db.trash so nothing is silently lost. Zotero items are
// never touched. "删除" now means "移入回收站", recoverable until purged.
function snapshotEntity(kind,rec){
 return {id:RDCore.uid(),kind,name:rec.name||"(未命名)",at:RDCore.formatTime(),
   record:RDCore.clone(rec)};
}
function impactOf(kind,id){
 const n=Object.values(D.db.notes||{}).filter(x=>
   (x.categoryIds||[]).includes(id)||(x.chapterIds||[]).includes(id)||
   (x.projectIds||[]).includes(id)).length;
 const children=D.db[kind].filter(x=>x.parentId===id).length;
 return {n,children};
}
async function deleteEntity(kind,id){
 const records=D.db[kind];const rec=records.find(x=>x.id===id);
 if(!rec)return;
 const labels={categories:"分类",projects:"研究项目",chapters:"章节"};
 const impact=impactOf(kind,id);
 const extra=[];
 if(impact.children)extra.push(`${impact.children} 个下级的“上级”指向会被解除（它们本身不会被删除）`);
 if(impact.n)extra.push(`${impact.n} 篇文献笔记中对该${labels[kind]}的关联会被解除（笔记正文保留）`);
 const message=`将“${rec.name}”移入回收站？\n\n`+
   (extra.length?"影响范围：\n• "+extra.join("\n• ")+"\n\n":"")+
   `这是可恢复操作：可在设置页的“回收站”中还原。\n`+
   `Zotero 文献与笔记正文均不会被删除。建议先导出 JSON 完整备份。`;
 if(!await rdConfirm(message))return;
 const snapshot=snapshotEntity(kind,rec);
 // Remember which notes referenced this entity so restore can reattach them.
 snapshot.noteRefs={};
 const key={categories:"categoryIds",chapters:"chapterIds",projects:"projectIds"}[kind];
 snapshot.noteRefs.notes=Object.entries(D.db.notes||{})
   .filter(([,x])=>(x[key]||[]).includes(id)).map(([k])=>k);
 snapshot.noteRefs.children=D.db[kind].filter(x=>x.parentId===id).map(x=>({id:x.id,parentId:x.parentId||""}));
 D.db.trash=D.db.trash||[];
 D.db.trash.unshift(snapshot);
 D.db[kind]=records.filter(x=>x.id!==id);
 for(const r of D.db[kind])if(r.parentId===id)r.parentId=rec.parentId||"";
 for(const n of Object.values(D.db.notes)){n[key]=(n[key]||[]).filter(x=>x!==id);}
 await persist();render();toast("已移入回收站，可在设置页还原");
}
async function restoreTrashItem(trashId){
 const t=(D.db.trash||[]).find(x=>x.id===trashId);
 if(!t){toast("回收站中没有这一项");return false;}
 if(t.kind==="sectionLink"){
   const result=RDCore.stageRestoreSectionLink(D.db,trashId);
   await rd18PersistStage(result.db,result.paperRef);
   render();toast("章节关联及原小节笔记已还原");return true;
 }
 // Deleted paper notes: restore the whole note record under its original key.
  if(t.kind==="matrixSummary"){
   const m=D.db.matrices.find(x=>x.id===t.matrixId);if(!m){toast("请先恢复原文献矩阵");return false;}
   m.summaries=m.summaries||[];if(m.summaries.some(s=>s.id===t.record.id)){toast("已有相同的比较结论，请先处理冲突");return false;}
   m.summaries.push(RDCore.clone(t.record));D.db.trash=D.db.trash.filter(x=>x.id!==trashId);
   await persist();render();toast("比较结论已恢复");return;
  }
  if(t.kind==="template"||t.kind==="matrix"){
   const list=t.kind==="template"?"templates":"matrices";
   D.db[list]=D.db[list]||[];
   if(D.db[list].some(x=>x.id===t.record.id)){toast("该记录已存在");return false;}
   D.db[list].push(RDCore.clone(t.record));
   if(t.kind==="template"&&t.wasDefault&&!rd14DefaultTemplate())D.db.settings.defaultTemplateId=t.record.id;
   D.db.trash=D.db.trash.filter(x=>x.id!==trashId);
   await persist();render();toast("已恢复");return;
  }
  if(t.kind==="note"){
   if(D.db.notes[t.record.key]){toast("同名笔记已存在，无法重复还原");return false;}
    D.db.notes[t.record.key]=RDCore.clone(t.record.note);
    D.db.trash=D.db.trash.filter(x=>x.id!==trashId);
    await persist();
    try{RDCore.updateIndexForKey(D.db,t.record.key,D.items.find(p=>RDCore.ref(p)===t.record.key));}catch(e){rdDebug("restore note index",e);}
    if(D.view==="notes")D.selectedNote=t.record.key;
    render();toast("已还原这篇文献笔记");
   return;
 }
 // Project / section snapshots created by deleteProject / deleteSection.
 if(t.kind==="project"||t.kind==="sections"){
   if(t.kind==="project"){
     if(D.db.projects.some(p=>p.id===t.project.id)){toast("同名项目已存在，无法重复还原");return false;}
     D.db.projects.push(t.project);
     D.db.projectPapers[t.project.id]=RDCore.clone(t.projectPapers||[]);
   }
   for(const s of (t.sections||[]))if(!D.db.sections.some(x=>x.id===s.id))D.db.sections.push(RDCore.clone(s));
   Object.assign(D.db.sectionNotes,RDCore.clone(t.sectionNotes||{}));
   for(const [k,v] of Object.entries(t.sectionPapers||{}))
     D.db.sectionPapers[k]=RDCore.clone(v);
   D.db.trash=D.db.trash.filter(x=>x.id!==trashId);
   await persist();render();toast("已还原“"+t.name+"”及其全部小节笔记");
   return;
 }
 if(D.db[t.kind]?.some(x=>x.id===t.record.id))
   {toast("同名实体已存在，无法重复还原");return false;}
 D.db[t.kind]=D.db[t.kind]||[];
 D.db[t.kind].push(t.record);
 const key={categories:"categoryIds",chapters:"chapterIds",projects:"projectIds"}[t.kind];
 for(const noteKey of (t.noteRefs?.notes||[])){
   const n=D.db.notes[noteKey];if(!n)continue;
   n[key]=n[key]||[];if(!n[key].includes(t.record.id))n[key].push(t.record.id);
 }
 for(const c of (t.noteRefs?.children||[])){
   const child=D.db[t.kind].find(x=>x.id===c.id);
   if(child)child.parentId=c.parentId;
 }
 D.db.trash=D.db.trash.filter(x=>x.id!==trashId);
 await persist();render();toast("已还原“"+t.name+"”及其关联");
}
async function purgeTrashItem(trashId){
 const t=(D.db.trash||[]).find(x=>x.id===trashId);
 if(!t)return;
 if(!await rdConfirm(`彻底删除回收站中的“${t.name}”？此操作不可撤销，且不会自动再生成备份。建议先导出 JSON。`))return;
 D.db.trash=D.db.trash.filter(x=>x.id!==trashId);
 await persist();render();toast("已从回收站彻底删除");
}
// v0.6: paper notes can be deleted. The whole note record (free text, analysis
// fields, custom fields) is snapshotted into the trash so it is recoverable
// until purged. Section notes are stored separately and are not affected.
async function deleteNote(key){
 const rec=D.db.notes[key];
 const p=D.items.find(x=>RDCore.ref(x)===key);
 const name=p?.title||key;
 const stats=[];
 if(rec){
  if(String(rec.freeText||"").trim())stats.push("自由笔记");
  if(Object.values(rec.analysis||{}).some(x=>String(x||"").trim()))stats.push("研究分析字段");
  if(Object.values(rec.custom||{}).some(x=>String(x||"").trim()))stats.push("自定义字段");
 }
 if(!stats.length&&!rec)return toast("这篇文献还没有笔记");
 D.db.trash=D.db.trash||[];
 const tid=RDCore.uid();
 D.db.trash.unshift({id:tid,kind:"note",name,at:RDCore.formatTime(),
   record:{key,note:RDCore.clone(rec||{})}});
 delete D.db.notes[key];
 if(D.selectedNote===key)D.selectedNote="";
 await persist();
 try{RDCore.updateIndexForKey(D.db,key,null);}catch(_){}
render();toast("笔记已移入回收站",{action:{label:"撤销",run:()=>restoreTrashItem(tid)}});
}
function fieldEditor(id=null,fromNote=false){
 const f=D.db.fields.find(x=>x.id===id)||{name:"",type:"text",options:[]};
 const body=`<form id="field-form" data-id="${v(id||"")}" data-from="${fromNote?"note":""}">
 <div class="callout-light" style="margin-bottom:15px">
  条目创建后进入条目库。将它加入某个笔记模板后，使用该模板的文献才会显示此条目。
 </div>
 ${input("条目名称","name",f.name,"用你自己的语言命名，如“研究背景”“理论对话”")}
 ${select("条目类型","type",[["text","短文本"],["textarea","长文本"],["number","数字"],["date","日期"],["select","单选"]],f.type)}
 ${textarea("单选项（每行一个，可留空）","options",(f.options||[]).join("\n"),"选择单选类型时才需要")}
 </form>`;
 modal(id?"编辑自定义条目":"新建自定义条目","CUSTOM FIELDS",body,`${btn("取消","close-modal")}${btn("保存条目","save-field",'',"primary")}`);
}
async function saveField(){
 let form=$("#field-form");if(!form)return;
 let name=form.elements.namedItem("name").value.trim();
 if(!name)return toast("请给条目取一个名称");
 const id=form.dataset.id,kind=form.elements.namedItem("type").value,fromNote=form.dataset.from==="note";
 let f=D.db.fields.find(x=>x.id===id);
 const options=form.elements.namedItem("options").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(f){
    if(f.type!==kind&&Object.values(D.db.notes).some(n=>String(n?.custom?.[id]??"").trim()))
      return toast("该条目已有内容，为避免转换造成数据丢失，请保持类型或创建新条目。");
    f.name=name;f.type=kind;f.options=options;
  }
 else D.db.fields.push({id:RDCore.uid(),name,type:kind,options,templateOnly:true});
 await persist();$("#modal-root").replaceChildren();render();
 // 从阅读卡片发起时：回到该文献的阅读卡片，新条目立即出现（已填内容已先落库）。
 if(fromNote&&D.current&&D.items.some(x=>RDCore.ref(x)===D.current))noteEditor(D.current);
 toast(fromNote?"条目已创建，已回到阅读卡片":"已保存");
}
async function deleteField(id){
 const f=D.db.fields.find(x=>x.id===id);
  if(!f||!await rdConfirm("归档字段“"+f.name+"”？原有填写内容与字段标识将保留。"))return;
  RDCore.archiveField(D.db,id);
  await persist();render();toast("字段已归档，可随时恢复");
}
function ideaEditor(id=null){
 const idea=D.db.ideas.find(x=>x.id===id)||RDCore.newIdea();
 const body=`<form id="idea-form" data-id="${v(id||"")}">
 ${input("研究想法标题（可以为空）","title",idea.title,"也可以只写下面的自由笔记")}
 ${select("进展（可以为空）","stage",[["","灵感收集"],["待验证","待验证"],["重点跟进","重点跟进"]],idea.stage)}
 ${textarea("研究问题、机制、数据、文献争议…","body",idea.body,"一句话即可保存，也允许整个条目为空")}
 <div class="field"><label>关联 Zotero 文献（可留空，可多选）</label>
 ${rd21Search("idea-paper-search","搜索题名，选择关联文献…","")}
 <div id="idea-paper-choices" style="max-height:190px;overflow:auto;margin-top:9px"></div></div>
 </form>`;
 modal(id?"编辑研究想法":"记录研究想法","RESEARCH IDEA",body,
 `${id?btn("删除","delete-idea",'data-id="'+v(id)+'"',"danger"):"<span></span>"}
 <div style="display:flex;gap:8px">${btn("取消","close-modal")}${btn("保存想法","save-idea",'',"primary")}</div>`);
 renderIdeaChoices(idea.linkedKeys||[]);
}
function renderIdeaChoices(selected){
 const query=$("#idea-paper-search")?.value.toLocaleLowerCase()||"";
 let choices=D.items.filter(p=>!query||[p.title,p.authors,p.doi].some(t=>String(t).toLowerCase().includes(query))).slice(0,35);
 patchHTML($("#idea-paper-choices"), choices.map(p=>`<label class="checkbox-pill ${selected.includes(RDCore.ref(p))?"checked":""}" style="display:flex;margin:4px 0">
 <input type="checkbox" data-idea-link="" value="${v(RDCore.ref(p))}" ${selected.includes(RDCore.ref(p))?"checked":""}/>
 <span>${v(short(p.title||"未命名文献",86))}</span></label>`).join(""));
}
async function saveIdea(){
 const form=$("#idea-form");if(!form)return;
 const id=form.dataset.id,old=D.db.ideas.find(x=>x.id===id);
 let idea=old||RDCore.newIdea();
 idea.title=form.elements.namedItem("title").value;
 idea.stage=form.elements.namedItem("stage").value;
 idea.body=form.elements.namedItem("body").value;
 // Keep already linked items that are not currently shown after filtering.
 const displayedKeys=all("[data-idea-link]").map(x=>x.value);
 const retained=(idea.linkedKeys||[]).filter(k=>!displayedKeys.includes(k));
 idea.linkedKeys=[...new Set([...retained,...all("[data-idea-link]:checked").map(x=>x.value)])];
 idea.updated=RDCore.formatTime();
 if(!old)D.db.ideas.unshift(idea);
 await persist();$("#modal-root").replaceChildren();render();toast("研究想法已保存");
}
async function deleteIdea(id){
 const idx=D.db.ideas.findIndex(x=>x.id===id);if(idx<0)return;
 const removed=D.db.ideas[idx];
 D.db.ideas=D.db.ideas.filter(x=>x.id!==id);
 await persist();$("#modal-root").replaceChildren();render();
 toast("研究想法已删除",{action:{label:"撤销",run:async()=>{
  if(D.db.ideas.some(x=>x.id===removed.id)){toast("该研究想法已存在");return false;}
  D.db.ideas.splice(Math.min(idx,D.db.ideas.length),0,removed);await persist();render();toast("已恢复研究想法");
 }}});
}
async function chooseFile(mode,title,filename,ext){
 return await RDApp.chooseFile({mode,title,filename,ext});
}
async function exportTable(format,legacy){
 try{
  const filename="智研文献导出_"+new Date().toISOString().slice(0,10)+(legacy?"_旧模板":"")+"."+format;
  const path=await chooseFile("save","导出研究数据",filename,format);
  if(!path)return;
  const sheets=RDCore.exportSheets(D.items,D.db,legacy);
  if(format==="csv"){
    await RDCore.getZotero().File.putContentsAsync(path,RDCore.csv(sheets[0][1]));
  }else{
    const bytes=RDXLSX.exportWorkbook(sheets);
    await IOUtils.write(path,bytes);
  }
  toast("已导出 "+format.toUpperCase()+" 文件");
 }catch(e){toast("导出失败："+e.message);}
}

function currentExport(){
 const scope={collections:D.collections};
 const scopeValue=D.exportScope||"all";
 let items=D.items;
 if(scopeValue==="manual"){
   // v0.6: user picked individual papers on the export page.
   const refs=D.exportSelection||new Set();
   items=D.items.filter(p=>refs.has(RDCore.ref(p)));
   scope.paperRefs=refs;
 }
 else if(scopeValue.startsWith("project:")){
   scope.projectId=scopeValue.slice(8);
   const refs=new Set(D.db.projectPapers[scope.projectId]||[]);
   for(const sec of D.db.sections.filter(x=>x.projectId===scope.projectId)){
     for(const key of D.db.sectionPapers[sec.id]||[])refs.add(key);
     for(const nk of Object.keys(D.db.sectionNotes||{})){
       if(nk.startsWith(sec.id+"|"))refs.add(nk.slice(sec.id.length+1));
     }
   }
   items=D.items.filter(p=>refs.has(RDCore.ref(p)));
   scope.paperRefs=refs;
 }
 if(scopeValue.startsWith("collection:")){
   const colID=scopeValue.slice(11);
   const colKeys=RDCore.descendantsOf(D.collections,colID);
   items=D.items.filter(p=>(p.collectionKeys||[]).some(k=>colKeys.has(k)));
   scope.paperRefs=new Set(items.map(RDCore.ref));
 }
 return {items,scope,scopeValue};
}
async function writeVerified(path,format,contents){
 if(format==="xlsx"){
   await IOUtils.write(path,contents);
 }else{
   if(IOUtils.writeUTF8)await IOUtils.writeUTF8(path,contents);
   else await RDCore.getZotero().File.putContentsAsync(path,contents);
 }
 if(!await IOUtils.exists(path))throw new Error("系统未在选定路径发现导出的文件。");
 const stats=await IOUtils.stat(path);
 const size=Number(stats.size||0);
 if(size<3)throw new Error("导出的文件大小异常，请更换保存位置后重试。");
 // Re-open what was actually written and confirm it is structurally valid.
 // This catches truncated writes and wrong paths that a size check alone misses.
 try{
   if(format==="xlsx"){
     const head=await IOUtils.read(path,{offset:0,length:4});
     if(!(head[0]===0x50&&head[1]===0x4b))throw new Error("文件不是有效的 XLSX(ZIP) 格式");
   }
   const back=await RDCore.getZotero().File.getContentsAsync(path);
   if(!back||String(back).length<2)throw new Error("回读内容为空");
 }catch(err){
   if(/回读内容为空|不是有效的/.test(err.message))throw err;
   // Binary read of a large xlsx via UTF-8 text may be lossy; existence + PK
   // header + size are sufficient. Do not fail an otherwise valid export.
 }
 return size;
}
async function exportStyled(format,sheetType="notes"){
 try{
   if((D.exportScope||"all")==="manual"&&!(D.exportSelection||new Set()).size)
     return toast("自选文献模式下还没有挑选任何文献，请先点击“挑选文献…”。");
   const {items,scope,scopeValue}=currentExport();
   const selected={projectId:scope.projectId||"",scopeRefs:scope.paperRefs||null,collections:D.collections};
   const result=RDStyledExport.exportData(D.items,D.db,selected);
   const today=new Date().toISOString().slice(0,10);
   const type=sheetType==="list"?"文献清单":"精读笔记";
   const filename=`智研_${format==="xlsx"?"文献阅读工作台":type}_${today}.${format}`;
   const path=await chooseFile("save", "保存到电脑（请选择目标文件夹）", filename,format);
   if(!path)return;
   let size;
   if(format==="xlsx"){
     size=await writeVerified(path,"xlsx",result.bytes);
   } else {
     const rows=sheetType==="list"?[
       ["文献编号","文献题名","作者与年份","研究项目","关联综述章节","阅读进度","重要程度"],
       ...result.rows.map(r=>[r.id,r.p.title,[r.p.authors,r.p.year].filter(Boolean).join(" · "),
         r.category,r.chapter,r.n.status||"",r.n.priority||""])
     ]:[
       ["文献编号","笔记模块","研究记录（可换行）","页码/图表","更新日期"],
       ...result.notes
     ];
     size=await writeVerified(path,"csv",RDCore.csv(rows));
   }
   D.exportPath=path;
   D.exportMessage=`${result.rowCount} 篇论文 · ${result.noteCount} 条笔记 · ${(size/1024).toFixed(1)} KB`;
   D.exportScope=scopeValue;
   navigate("data");
   toast("文件已保存，请核对上面的保存路径");
 }catch(e){toast("导出失败："+e.message);saveState("导出失败："+e.message)}
}
async function exportV3(format,kind){
 try{
  if((D.exportScope||"all")==="manual"&&!(D.exportSelection||new Set()).size)
    return toast("自选文献模式下还没有挑选任何文献，请先在导出页点击“挑选文献…”。");
  const {items,scope,scopeValue}=currentExport();
  const today=new Date().toISOString().slice(0,10);
  const name={all:"完整研究资料",legacy:"旧版文献矩阵",notes:"文献阅读笔记",sections:"综述章节笔记"}[kind]||"文献资料";
  const fileName="智研_"+name+"_"+today+"."+format;
  const path=await chooseFile("save","导出研究笔记到电脑",fileName,format);
  if(!path)return;
  let sheets=RDCore.exportProjectSheets(items,D.db,scope);
  const generalSheet=sheets.find(x=>x[0]==="文献阅读笔记");
  const sectionSheet=sheets.find(x=>x[0]==="章节笔记");
  const bibliography=RDCore.sheetRows(items,D.db,kind==="legacy");
  if(format==="csv"){
    const rows=kind==="sections"?sectionSheet[1] :
      kind==="legacy"?bibliography:generalSheet[1];
    const size=await writeVerified(path,format,RDCore.csv(rows));
    D.exportPath=path;D.exportMessage=`${rows.length-1} 条数据 · ${size} 字节`;
  }else{
    const main=["文献库",bibliography];
    let exportSheets=[main,...sheets];
    // Keep old-style auxiliary worksheets in legacy export for compatibility.
    if(kind==="legacy")exportSheets.push(...RDCore.exportSheets(items,D.db,true).slice(1));
    const bytes=RDXLSX.exportWorkbook(exportSheets);
    const size=await writeVerified(path,format,bytes);
    D.exportPath=path;
    const num=exportSheets.map(([n,rows])=>n+":"+Math.max(0,rows.length-1)).join("；");
    D.exportMessage=`${(size/1024).toFixed(1)} KB · ${num}`;
  }
  D.exportScope=scopeValue;
  navigate("data");
  toast("导出成功！已显示保存位置。");
 }catch(e){toast("导出失败："+e.message);saveState("导出失败："+e.message);}
}
async function revealExport(){
 if(!D.exportPath)return;
 if(!(await RDApp.reveal(D.exportPath)))toast("无法打开文件夹，请手动复制路径："+D.exportPath);
}
async function importTable(format){
 try{
  const path=await chooseFile("open","导入已有文献矩阵","",""+format);
  if(!path)return;
  const rows=format==="csv"?RDCore.parseCSV(await RDCore.getZotero().File.getContentsAsync(path)):await RDXLSX.importWorkbook(path);
  // The import touches only research note fields; it never creates/edits Zotero entries.
  const preview=RDCore.clone(D.db);
  const result=RDCore.mapImport(rows,D.items,preview);
  if(!await rdConfirm(`识别到 ${result.matched} 篇可关联的 Zotero 文献；${result.missing} 篇未找到；${result.ambiguous} 篇匹配冲突。\n\n仅把匹配文献的研究分析合并到插件本地数据，继续吗？`))return;
  D.db=preview;await persist();
  // 批量导入可能影响大量笔记，完整重建索引
  try{RDCore.buildIndex(D.db,D.items);}catch(_){}
  render();
  toast("导入完成：匹配 "+result.matched+" 篇");
 }catch(e){toast("导入失败："+e.message);}
}
async function backupNow(){
 try{
  // Flush any pending edits first so the backup matches what the user sees.
  if($("#paper-form"))await savePaper();
  if($("#section-note-form"))await saveSectionNote();
  const file=await RDCore.backupCurrent("manual");
  if(!file)return toast("当前还没有研究数据需要备份");
  D.db.backups=D.db.backups||[];
  D.db.backups.push({at:RDCore.formatTime(),file});
  if(D.db.backups.length>12)D.db.backups=D.db.backups.slice(-12);
  await persist();
  render();
  toast("已创建并校验时间点备份");
 }catch(e){toast("备份失败："+e.message);}
}
async function backupJSON(){
 try{
  const path=await chooseFile("save","备份全部研究数据",
    "智研研究备份_"+new Date().toISOString().slice(0,10)+".json","json");
  if(!path)return;
  await RDCore.getZotero().File.putContentsAsync(path,JSON.stringify(D.db,null,2));
  toast("已导出完整 JSON 备份");
 }catch(e){toast("备份失败："+e.message);}
}
async function restoreJSON(){
 try{
  const path=await chooseFile("open","从备份恢复研究工作台","","json");
  if(!path)return;
  const obj=RDCore.validateDB(JSON.parse(await RDCore.getZotero().File.getContentsAsync(path)));
  if(!await rdConfirm("恢复 JSON 会用备份覆盖当前的全部插件笔记、分类和研究选题。建议先导出当前备份。确定继续吗？"))return;
  rdUndoDismiss();rd14MigrateTemplates(obj);D.db=obj;rdHydrateMatrixHistory();resetMatrixUI();await persist();render();toast("完整备份已恢复");
 }catch(e){toast("恢复失败："+e.message);}
}
function clipboard(text){
 RDApp.copyText(text);
}
async function refresh(){
 if(matrixSummaryDirty()){toast("请先保存或关闭比较窗口");return;}
 if($("#paper-form"))await savePaper();
 if($("#section-note-form"))await saveSectionNote();
 if($("#rd-matrix-cell-editor")&&!await rdConfirm("当前矩阵单元格未保存，放弃编辑并刷新？"))return;
 D.inlineEdit="";rd090.anchor=rd090.end=null;rd090.page=1;
 saveState("正在刷新 Zotero 文献…");
 try{
  const result=await RDCore.readZoteroItems();D.items=result.items;D.errors=result.errors;D.collections=result.collections||[];D.libraries=result.libraries||[];
  D.stale=!!result.stale;D.snapshotAt=result.snapshotAt||null;
  if(D.stale)toast("未能连接 Zotero，当前显示的是离线快照"+(D.snapshotAt?"（"+D.snapshotAt.slice(0,16).replace("T"," ")+"）":"")+"。启动 Zotero 后点击「刷新」即可更新。");
  try{RDCore.buildIndex(D.db,D.items);}catch(_){}
  render();saveState("✓ Zotero 文献已刷新");
  toast("读取了 "+D.items.length+" 篇 Zotero 文献");
 }catch(e){toast("读取 Zotero 失败："+e.message);saveState("Zotero 读取出错");}
}
async function click(e){
  if(!rdReady||rd17Busy||rd18Busy)return;
  const nav=e.target.closest("[data-view]");if(nav){
       if(matrixSummaryDirty()&&!await rdConfirm("比较结论尚未保存，放弃修改？"))return;
       if($("#paper-form"))await savePaper();if($("#section-note-form"))await saveSectionNote();
       if($("#rd-matrix-cell-editor")&&!await rdConfirm("当前单元格尚未保存，放弃编辑？"))return;
       D.inlineEdit="";$("#modal-root").replaceChildren();navigate(nav.dataset.view);return;}
 const t=e.target.closest("[data-action]");if(!t)return;
 const a=t.dataset.action, id=t.dataset.id,kind=t.dataset.kind,key=t.dataset.key;
 if(rd11Menu?.panel.contains(t))rd11CloseMenu();
 if(a.startsWith("rd15-")){rd15PickAction(a,id);return;}
 if(a==="rd16-tab"){rd16Tab(id);return;}
 if(a==="rd16-jump"){rd16Jump(id);return;}
 if(a==="rd21-prev"){rd21StepField(-1);return;}
 if(a==="rd21-next"){rd21StepField(1);return;}
 if(a==="rd21-editor-mode"){rd21ToggleEditor();return;}
 if(a==="rd16-back"){await rd16Leave();return;}
 if(a==="rd16-manage-templates"){await savePaper();navigate("fields");return;}
 if(a==="matrix-set-sort"){
   if(D.view!=="matrices")return;
   try{await matrixSetSort(t.dataset.sort||"");}catch(err){toast("排序保存失败："+err.message);}
   return;
 }
 if(a==="home-metric"){
   if(rd10Metrics.some(([k])=>k===id)){rd10Metric=id;rd11RefreshDashboard();}
   return;
 }
 if(a==="undo-delete"){e.preventDefault();await rdUndoRun();return;}
 if(a==="dismiss-delete-undo"){e.preventDefault();rdUndoDismiss();return;}
 if(a==="backdrop"&&e.target!==t)return;
  try{
   if(D.inlineEdit&&$("#paper-form")&&!["save-paper","finish-inline"].includes(a)){
     await savePaper();D.inlineEdit="";render();
   }
   if($("#rd-matrix-cell-editor")&&!["matrix-save-cell","matrix-cancel-cell","matrix-edit-cell"].includes(a)){
     if(!await rdConfirm("当前单元格尚未保存，放弃编辑？"))return;
     patchHTML($("#rd-matrix-table"),matrixTable(selectedMatrix()));
   }
   switch(a){
     case "rd17-open":await rd17Open();break;
     case "rd17-preview":rd17Parse();break;
     case "rd17-back":rd17Paste();break;
     case "rd17-policy":rd17Policy();break;
     case "rd17-confirm":await rd17Commit();break;
     case "inline-edit":if($("#paper-form"))await savePaper();D.selectedNote=key;noteEditor(key);break;
     case "finish-inline":await savePaper();D.inlineEdit="";render();break;
     case "note-history":if($("#paper-form"))await savePaper();noteHistory(key);break;
     case "preview-history":previewHistory(key,id);break;
     case "restore-history":
       if(await rdConfirm("恢复该版本？当前通用笔记会保留为历史版本。")&&RDCore.restoreNoteVersion(D.db,key,id)){
         await persist();$("#modal-root").replaceChildren();if(rd16Session){rd16MountAnalysis();rd16Progress();}render();toast("版本已恢复");
       }break;
     case "export-note-md":await exportNoteMarkdown(key);break;
     case "restore-field":{const f=D.db.fields.find(f=>f.id===id);if(f){f.archived=false;await persist();render();}break;}
     case "move-field-up":case "move-field-down":{
       const i=D.db.fields.findIndex(f=>f.id===id),j=i+(a==="move-field-up"?-1:1);
       if(i>=0&&j>=0&&j<D.db.fields.length){[D.db.fields[i],D.db.fields[j]]=[D.db.fields[j],D.db.fields[i]];await persist();render();}break;}
     case "new-template":templateEditor();break;
     case "edit-template":templateEditor(id);break;
     case "save-template":await saveTemplate();break;
     case "template-add-entry":rd14AddExistingEntry();break;
     case "template-entry-up":case "template-entry-down":case "template-entry-remove":{
       const row=t.closest("[data-rd14-entry]"),list=row?.parentElement;
       if(!row||!list)break;
       if(a==="template-entry-remove")row.remove();
       else if(a==="template-entry-up"&&row.previousElementSibling)list.insertBefore(row,row.previousElementSibling);
       else if(a==="template-entry-down"&&row.nextElementSibling)list.insertBefore(row.nextElementSibling,row);
       break;}
     case "set-default-template":case "clear-default-template":{
       if(a==="set-default-template"&&!D.db.templates.some(x=>x.id===id))break;
       D.db.settings=D.db.settings||{};
       D.db.settings.defaultTemplateId=a==="set-default-template"?id:"";
       await persist();render();toast(a==="set-default-template"?"已设为新建笔记的默认模板":"已取消默认模板");break;}
     case "copy-template":{const x=D.db.templates.find(t=>t.id===id);if(x){
       let name=x.name+"（副本）",i=2;
       while(D.db.templates.some(t=>t.name===name))name=x.name+"（副本 "+i++ +"）";
       D.db.templates.push({...RDCore.clone(x),id:RDCore.uid(),name});await persist();render();
     }break;}
     case "delete-template":{
        const x=D.db.templates.find(t=>t.id===id);if(x){
          const tid=RDCore.uid();
          const wasDefault=D.db.settings?.defaultTemplateId===id;
          D.db.trash.unshift({id:tid,kind:"template",name:x.name,at:RDCore.formatTime(),record:RDCore.clone(x),wasDefault});
          if(wasDefault)D.db.settings.defaultTemplateId="";
          D.db.templates=D.db.templates.filter(t=>t.id!==id);await persist();render();
          toast("模板已移入回收站",{action:{label:"撤销",run:()=>restoreTrashItem(tid)}});
        }break;}

     case "choose-matrix":selectMatrix(id);break;
     case "new-matrix":matrixEditor();break;
     case "edit-matrix":matrixEditor(id);break;
     case "save-matrix":await saveMatrix();break;
     case "matrix-filter-add":{
       const node=document.createElementNS(HTML_NS,"div");mountHTML(node,filterRow());$("#rd090-filter-list").appendChild(node.firstElementChild);
       $("#rd19-filter").open=true;rd19FilterSummary();break;}
     case "matrix-filter-remove":t.closest(".rd090-filter-row")?.remove();rd19FilterSummary();break;
     case "matrix-pick-all":case "matrix-pick-none":
       all("#rd090-manual-picker .rd080-pick").filter(row=>!row.hidden).forEach(row=>row.querySelector("input").checked=a==="matrix-pick-all");rd15RefreshCoverage();break;
     case "matrix-field-up":case "matrix-field-down":{
       const row=t.closest(".rd080-field-row");if(a==="matrix-field-up"&&row.previousElementSibling)row.parentNode.insertBefore(row,row.previousElementSibling);
       if(a==="matrix-field-down"&&row.nextElementSibling)row.parentNode.insertBefore(row.nextElementSibling,row);break;}
     case "matrix-transpose":{const m=selectedMatrix();m.transpose=!m.transpose;rd090.anchor=rd090.end=null;await persist();render();break;}
     case "matrix-select-mode":rd090.select=!rd090.select;rd090.anchor=rd090.end=null;render();break;
     case "matrix-prev":rd090.page--;matrixRefresh();break;
     case "matrix-next":rd090.page++;matrixRefresh();break;
     case "matrix-compact":case "matrix-highlight":{
       const m=selectedMatrix(),prop=a==="matrix-compact"?"compact":"highlight";m[prop]=!m[prop];await persist();render();break;}
     case "matrix-reset-width":selectedMatrix().widths={};await persist();matrixRefresh();break;
     case "matrix-save-query":selectedMatrix().query=D.matrixQuery;await persist();toast("搜索已保存为矩阵视图");break;
     case "matrix-edit-cell":if(rd090.select)matrixChooseCell(t,e.shiftKey);else editMatrixCell(t);break;
     case "matrix-save-cell":await saveMatrixCell();break;
     case "matrix-cancel-cell":matrixRefresh(false);await rdDeliverQueuedExcerpt();break;
     case "matrix-copy-range":clipboard(RDCore.matrixTSV(requireMatrixRange(false).map(row=>row.map(c=>c.value))));toast("已复制选中区域");break;
     case "matrix-paste-range":matrixPasteDialog();break;
     case "matrix-fill-range":matrixFillDialog();break;
     case "matrix-clear-range":matrixBatchPreview(requireMatrixRange().flat().map(c=>({key:c.key,field:c.field,expected:c.value,value:""})));break;
     case "matrix-preview-paste":{
       const text=$("#rd090-paste-form").elements.namedItem("text").value;
       matrixBatchPreview(RDCore.matrixPastePlan(matrixGridNow(),rd090.anchor,rd090.end,RDCore.parseMatrixTSV(text)));break;}
     case "matrix-preview-fill":{
       const text=$("#rd090-fill-form").elements.namedItem("text").value;
       matrixBatchPreview(requireMatrixRange().flat().map(c=>({key:c.key,field:c.field,expected:c.value,value:text})));break;}
     case "matrix-confirm-batch":{
       if(!rd090Pending||rd090Pending.matrixId!==selectedMatrix().id)throw Error("批量预览已失效，请重新选择");
       const n=await applyMatrixChanges(rd090Pending.changes);rd090Pending=null;$("#modal-root").replaceChildren();matrixRefresh();toast("已修改 "+n+" 个单元格");break;}
     case "matrix-undo":await matrixUndoRedo(true);break;
     case "matrix-redo":await matrixUndoRedo(false);break;
     case "matrix-mark-range":case "matrix-unmark-range":{
       const m=selectedMatrix();m.marks=m.marks||{};for(const c of requireMatrixRange(false).flat()){
        const token=JSON.stringify([c.key,c.field]);if(a==="matrix-mark-range")m.marks[token]="star";else delete m.marks[token];
       }await persist();matrixRefresh(false);break;}
     case "matrix-compare":if(!matrixSummaryDirty()||await rdConfirm("比较结论尚未保存，放弃修改？"))matrixCompareDialog();break;
     case "matrix-show-compare":{
       const form=$("#rd090-compare-form"),refs=[...form.querySelectorAll("[data-compare-paper]:checked")].map(x=>x.dataset.comparePaper);
       if(refs.length<2||refs.length>4)return toast("请选择 2–4 篇文献");
       matrixCompareView(form.elements.namedItem("field").value,refs);break;}
     case "matrix-save-summary":await matrixSaveSummary();break;
     case "matrix-summaries":matrixSummaries();break;
     case "matrix-open-summary":{
       const s=selectedMatrix().summaries?.find(s=>s.id===t.dataset.summary);if(s)matrixCompareView(s.field,s.paperRefs);break;}
     case "matrix-delete-summary":{
        const m=selectedMatrix();{
         const s=m.summaries?.find(s=>s.id===t.dataset.summary);if(s){
           const tid=RDCore.uid();
           D.db.trash.unshift({id:tid,kind:"matrixSummary",name:m.name+" / "+s.fieldName,at:RDCore.formatTime(),matrixId:m.id,record:RDCore.clone(s)});
           m.summaries=m.summaries.filter(x=>x.id!==s.id);await persist();matrixSummaries();
           toast("比较结论已删除",{action:{label:"撤销",run:async()=>{const ok=await restoreTrashItem(tid);if(ok===false)return false;
             if($("#modal-root [data-rd-summary-list]")?.dataset.rdSummaryList===m.id&&selectedMatrix()?.id===m.id)matrixSummaries();
           }}});
         }}break;}
     case "matrix-summary-export":await matrixSummaryExport();break;
     case "matrix-stats":matrixStatsDialog();break;
     case "matrix-duplicate":{
       const m=RDCore.clone(selectedMatrix());m.id=RDCore.uid();m.name+="（副本）";m.summaries=[];D.db.matrices.push(m);await persist();selectMatrix(m.id);break;}
     case "matrix-export":await exportMatrix(t.dataset.format);break;
     case "matrix-open-note":
       if(matrixSummaryDirty()&&!await rdConfirm("比较结论尚未保存，放弃修改？"))break;
       $("#modal-root").replaceChildren();
       if(rd16Paper(key))noteEditor(key);
       else toast("原 Zotero 文献已移除，尚无笔记");break;
case "delete-matrix":{const m=selectedMatrix();if(m){
        const tid=RDCore.uid();
        D.db.trash.unshift({id:tid,kind:"matrix",name:m.name,at:RDCore.formatTime(),record:RDCore.clone(m)});
        D.db.matrices=D.db.matrices.filter(x=>x.id!==m.id);D.selectedMatrix="";D.matrixQuery="";resetMatrixUI();rdMatrixHistoryDirty=true;await persist();render();
        toast("矩阵已移入回收站",{action:{label:"撤销",run:()=>restoreTrashItem(tid)}});}break;}
     case "go-organize":navigate("organize");break;
    case "go-fields":navigate("fields");break;
    case "go-workspace":navigate("workspace");break;
    case "go-notes":navigate("notes");break;
    case "go-library":navigate("library");break;
    case "toggle-folder":{
      /* 集合标识已改为 Zotero key（如 78A9H92L），不能再 Number() 转换，
         否则得到 NaN，openFolders.has(c.key) 永远为 false，目录无法展开。 */
      const folderId=String(id||"");
      if(!folderId)break;
      if(D.openFolders.has(folderId))D.openFolders.delete(folderId);
      else D.openFolders.add(folderId);
      const oldScroll=$('.folder-scroller')?.scrollTop||0;
      render();if($('.folder-scroller'))$('.folder-scroller').scrollTop=oldScroll;break;}
    case "choose-folder":
      D.collectionID=id||null;D.pageNo=1;D.includeChildren=true;
      navigate("library");break;
    case "show-note":{const changed=D.selectedNote!==key;D.selectedNote=key;render();if(changed){const reader=$(".rd21-note-body");if(reader)reader.scrollTop=0;}break;}
    case "delete-note":await deleteNote(key);break;
    case "delete-excerpt":await deleteExcerpt(key,id);break;
    case "recategorize-excerpt":{
      const n=D.db.notes[key];const e=n?.excerpts?.find(x=>x.id===id);
      if(!e)return toast("找不到这条摘录");
      excerptClassifier({key,text:e.text,page:String(e.page||""),source:e.source||"reader",excerptId:e.id,comment:e.comment||""});
      break;}
    case "save-excerpt":await saveExcerpt();break;
    case "save-annotations":await saveAnnotations();break;
    case "ann-pick-all":case "ann-pick-none":{
      const on=a==="ann-pick-all";
      all("[data-ann]").forEach(box=>box.checked=on);
      break;}
    case "choose-project":D.selectedProject=id;D.selectedSection="";navigate("workspace");break;
    case "toggle-section-tree":if(rd092FoldedSections.has(id))rd092FoldedSections.delete(id);else rd092FoldedSections.add(id);render();break;
    case "choose-section":D.selectedSection=id;navigate("workspace");break;
    case "new-project":projectEditor();break;
    case "edit-project":projectEditor(id);break;
    case "save-project":await saveProject();break;
    case "archive-project":await archiveProject(id);break;
    case "delete-project":await deleteProject(id);break;
    case "new-section":sectionEditor(t.dataset.project,t.dataset.parent||"");break;
    case "edit-section":{
      const sec=D.db.sections.find(x=>x.id===id);
      if(sec)sectionEditor(sec.projectId,sec.parentId||"",id);break;}
    case "save-section":await saveSection();break;
    case "archive-section":await archiveSection(id);break;
    case "delete-section":await deleteSection(id);break;
    case "restore-project":{
      const project=D.db.projects.find(x=>x.id===id);if(project)project.archived=false;
      D.selectedProject=id;await persist();navigate("workspace");toast("项目已恢复");break;}
    case "restore-section":{
      const sec=D.db.sections.find(x=>x.id===id);if(sec)sec.archived=false;
      D.selectedSection=id;await persist();navigate("workspace");toast("章节已恢复");break;}
    case "manage-section-fields":sectionFieldsEditor(id);break;
    case "save-section-field":await addSectionField();break;
    case "remove-section-field":await removeSectionField(t.dataset.section,t.dataset.field);break;
    case "link-papers":linkPaperModal(id);break;
    case "save-linked-papers":await saveLinkedPapers();break;
    case "link-from-paper":
      if($("#paper-form"))await savePaper();
      linkFromPaper(key);break;
    case "save-link-one":await saveLinkOne();break;
    case "rd18-toggle-project":rd18ToggleTree("project",id);break;
    case "rd18-toggle-branch":rd18ToggleTree("section",id);break;
    case "rd18-unlink":await rd18Unlink(t.dataset.section,key);break;
    case "rd18-toggle-meta":rd18ToggleMeta();break;
    case "open-section-note":
      if($("#paper-form"))await savePaper();
      sectionNoteEditor(t.dataset.section,key);break;
    case "save-section-note":await saveSectionNote();toast("章节笔记已保存");break;
    case "export-v3":await exportV3(t.dataset.format,t.dataset.kind);break;
    case "export-styled":await exportStyled(t.dataset.format,t.dataset.sheet||"notes");break;
    case "pick-export-papers":manualExportPicker();break;
    case "pick-export-all":case "pick-export-none":{
      D.exportSelection=D.exportSelection||new Set();
      const on=a==="pick-export-all";
      all("[data-export-pick]").forEach(box=>{
        box.checked=on;
        box.closest(".checkbox-pill")?.classList.toggle("checked",on);
        if(on)D.exportSelection.add(box.dataset.exportPick);
      });
      if(!on)D.exportSelection.clear();
      const counter=$("#manual-count");if(counter)counter.textContent=String(D.exportSelection.size);
      break;}
    case "reveal-export":await revealExport();break;
    case "prev-page":D.pageNo=Math.max(1,D.pageNo-1);patchHTML($("#library-results"),libraryList());if($(".rd21-library-scroll"))$(".rd21-library-scroll").scrollTop=0;break;
    case "next-page":D.pageNo++;patchHTML($("#library-results"),libraryList());if($(".rd21-library-scroll"))$(".rd21-library-scroll").scrollTop=0;break;
    case "refresh-items":await refresh();break;
    case "edit-paper":if($("#paper-form"))await savePaper();noteEditor(key);break;
    case "save-paper":await savePaper();toast("笔记已保存");break;
    case "close-modal":case "backdrop":await closeModal();break;
    case "add-excerpt":excerptClassifier({key,text:"",page:"",source:"manual"});break;
    case "copy-citation":{
      const p=rd16Paper(key);if(!p)return toast("未找到参考信息");
      clipboard([p.authors,p.year&&"("+p.year+")",p.title,p.journal,p.doi&&"https://doi.org/"+p.doi].filter(Boolean).join(". "));
      toast("引用信息已复制");break;}
    case "new-entity":entityEditor(kind);break;
    case "rename-entity":entityEditor(kind,id);break;
    case "save-entity":await saveEntity();break;
    case "delete-entity":await deleteEntity(kind,id);break;
    case "new-field":{
      // 从阅读卡片发起时，先落库卡片中已输入的内容，避免弹窗替换丢草稿。
      const fromNote=!!$("#paper-form");
      if(fromNote)await savePaper();
      fieldEditor(null,fromNote);break;}
    case "edit-field":fieldEditor(id);break;
    case "save-field":await saveField();break;
    case "delete-field":await deleteField(id);break;
    case "new-idea":ideaEditor();break;
    case "edit-idea":ideaEditor(id);break;
    case "save-idea":await saveIdea();break;
    case "delete-idea":await deleteIdea(id);break;
    case "export":await exportTable(t.dataset.format,t.dataset.legacy==="true");break;
    case "import":await importTable(t.dataset.format);break;
    case "backup":await backupJSON();break;
    case "restore":await restoreJSON();break;
    case "backup-now":await backupNow();break;
    case "restore-trash":await restoreTrashItem(id);break;
    case "purge-trash":await purgeTrashItem(id);break;
    case "clear-filters":
      D.search="";D.category="";D.chapter="";D.project="";D.status="";D.library="";D.pageNo=1;render();break;
  }
 }catch(err){toast("操作失败："+err.message);}
}
async function change(e){
 if(rd17Busy||rd18Busy)return;
 if(e.target.matches("[data-rd18-section]")){rd18ChangeSection(e.target);return;}
 if(e.target.matches("[data-rd17-target],[data-rd17-action]")){rd17Change(e.target);return;}
 if(rd11Menu?.panel.contains(e.target))rd11CloseMenu();
 if(e.target.matches("#rd10-home-project")){
   rd10ProjectScope=e.target.value;rd11RefreshDashboard();return;
 }
 if(e.target.matches("#rd10-export-format")){D.exportFormat=e.target.value;render();return;}

 if(e.target.matches("#rd092-project-select")){
   if(e.target.value){D.selectedProject=e.target.value;D.selectedSection="";navigate("workspace");}return;
 }
 if(e.target.matches('#rd-matrix-form [name="scopeMode"]')){
   rd19ScopeChange($("#rd-matrix-form"));return;
 }
 if(e.target.matches("#rd19-filter-other")){const form=rd15Form();if(form)rd15SyncFilters(form);return;}
 if(e.target.matches('#rd-matrix-form [data-rule-field],#rd-matrix-form [data-rule-op]')){rd19FilterControlChange(e.target);return;}
 if(e.target.matches('#rd-matrix-form [name="filterJoin"],#rd-matrix-form [data-rule-value]')){rd19FilterSummary();return;}
 if(e.target.matches("#rd15-source,#rd15-template")){rd15Paint();return;}
 if(e.target.matches("[data-rd15-candidate]")){
   const form=rd15Form();if(!form)return;
   const s=form.rd15State,id=e.target.dataset.rd15Candidate,f=rd15FieldInfo(id,s.catalog);
   if(e.target.checked&&!f.archived&&!f.missing)s.selected=[...new Set([...s.selected,id])];
   else s.selected=s.selected.filter(x=>x!==id);
   rd15Paint(form,false);return;
 }
 if(e.target.matches('#rd-matrix-form [name="scopeId"],#rd-matrix-form [name="scopeChildren"],#rd-matrix-form [data-matrix-paper]')){rd15RefreshCoverage();return;}
 if(e.target.matches("#rd090-page-size")){
   if($("#rd-matrix-cell-editor")){e.target.value=String(rd090.size);return toast("请先保存或取消正在编辑的单元格");}
   rd090.size=Number(e.target.value)||30;rd090.page=1;matrixRefresh();return;
 }
 if(e.target.matches("#rd-note-status,#rd-note-priority,#rd-note-sort")){
   if(D.inlineEdit){await savePaper();D.inlineEdit="";}
   const field={"rd-note-status":"noteStatus","rd-note-priority":"notePriority","rd-note-sort":"noteSort"}[e.target.id];
   D[field]=e.target.value;render();return;
 }
 if(e.target.matches('#paper-form [name="templateId"]')){
   const form=$("#paper-form"),key=form.dataset.key,session=rd16Session;
   if(session){
     if(session.switching)return;
     session.switching=true;form.inert=true;
     try{
       await savePaper();
       if(rd16Session===session&&$("#paper-form")===form){
         session.field="";session.scroll=0;rd16MountAnalysis();rd16Progress();
       }
     }finally{session.switching=false;if(form.isConnected)form.inert=false;}
   }else{
     await savePaper();
     if($("#paper-form")===form){if(D.inlineEdit)render();else noteEditor(key);}
   }
   return;
 }
 if(e.target.matches("[data-export-pick]")){exportPickChange(e.target);return;}
 if(e.target.matches("#include-subfolders")){D.includeChildren=e.target.checked;D.pageNo=1;render();return;}
 if(e.target.matches("#export-scope")){D.exportScope=e.target.value;render();return;}
 if(e.target.matches("#link-folder")){
   D.linkFolder=e.target.value;renderLinkList();return;
 }
 if(e.target.matches("[data-link-paper]")){
   const k=e.target.dataset.linkPaper;
   if(e.target.checked)D.linkSelections.add(k);else D.linkSelections.delete(k);
   e.target.closest(".link-pick-row")?.classList.toggle("selected",e.target.checked);
   const counter=$("#link-chosen-count");if(counter)counter.textContent=`已选择 ${D.linkSelections.size} 篇`;
   return;
 }
 if(e.target.closest("#section-note-form"))scheduleSectionNoteSave();
 if(e.target.matches("#filter-cat")){D.category=e.target.value;D.pageNo=1;render();}
 if(e.target.matches("#filter-ch")){D.chapter=e.target.value;D.pageNo=1;render();}
 if(e.target.matches("#filter-project")){D.project=e.target.value;D.pageNo=1;render();}
 if(e.target.matches("#filter-status")){D.status=e.target.value;D.pageNo=1;render();}
 if(e.target.matches("#filter-lib")){D.library=e.target.value;D.pageNo=1;render();}
 if(e.target.closest("#paper-form")){rd16Progress();schedulePaperSave();}
}
async function inputListener(e){
 if(rd17Busy||rd18Busy)return;
 if(e.target.matches("#rd18-chapter-query")){if(rd18Picker){rd18Picker.query=e.target.value;rd18PaintChapters();}return;}
 if(e.target.matches("#rd-matrix-query")){
   if($("#rd-matrix-cell-editor")){e.target.value=D.matrixQuery||"";return toast("请先保存或取消正在编辑的单元格");}
   D.matrixQuery=e.target.value;rd090.page=1;matrixRefresh();return;
 }
 if(e.target.matches('#rd-matrix-form [data-rule-value]')){rd19FilterSummary();return;}
 if(e.target.matches("#rd15-query")){rd15Paint();return;}
 if(e.target.matches("#rd-matrix-picker-search")){
   const q=e.target.value.toLocaleLowerCase();all("#rd090-manual-picker .rd080-pick").forEach(row=>row.hidden=!(row.dataset.matrixSearch||"").includes(q));return;
 }
 if(e.target.matches("#search-notes")){
    if(D.inlineEdit){await savePaper();D.inlineEdit="";}
    D.noteQuery=e.target.value;
    // Filter the note list in place and refresh the detail without losing the search input's focus.
   const allHTML=new DOMParser().parseFromString(notes(),"text/html");
   const list=$("#note-results"), detail=$("#note-detail");
   if(list)patchHTML(list,allHTML.querySelector("#note-results")?.innerHTML||"");
   if(detail)patchHTML(detail,allHTML.querySelector("#note-detail")?.innerHTML||"");
    const count=$("#rd-note-match-count");if(count)count.textContent=allHTML.querySelector("#rd-note-match-count")?.textContent||"";
 }
 if(e.target.matches("#link-search")){
   D.linkQuery=e.target.value;renderLinkList();
 }
 if(e.target.closest("#section-note-form"))scheduleSectionNoteSave();
 if(e.target.matches("#search-papers")){
  D.search=e.target.value;D.pageNo=1;
  const list=$("#library-results");
  if(list)patchHTML(list,libraryList());
  const sc=$(".rd21-library-scroll");if(sc)sc.scrollTop=0;
  const n=$("#library-count");if(n)n.textContent=libFiltered().length+" 篇";
 }
 if(e.target.matches("#idea-paper-search")){
  const selected=all("[data-idea-link]:checked").map(x=>x.value);
  const id=$("#idea-form")?.dataset.id;
  const old=D.db.ideas.find(x=>x.id===id);
  renderIdeaChoices([...new Set([...(old?.linkedKeys||[]),...selected])]);
 }
 if(e.target.closest("#paper-form")){rd16Progress();schedulePaperSave();}
}
let rd092InitPromise=null;
function init(){if(!rd092InitPromise)rd092InitPromise=initOnce();return rd092InitPromise;}
async function initOnce(){
 rd092Init();
 document.addEventListener("pointerdown",matrixResizeStart);
 document.addEventListener("pointermove",matrixResizeMove);
 document.addEventListener("pointerup",()=>matrixResizeEnd().catch(err=>toast(err.message)));
 document.addEventListener("pointercancel",()=>matrixResizeEnd().catch(err=>toast(err.message)));
 document.addEventListener("pointerdown",matrixDragStart);
 document.addEventListener("pointermove",matrixDragOver);
 document.addEventListener("pointerup",ev=>matrixDrop(ev).catch(err=>toast(err.message)));
 document.addEventListener("pointercancel",()=>{rd090Drag=null;all(".rd090-drop-target").forEach(th=>th.classList.remove("rd090-drop-target"));});
 document.addEventListener("click",e=>{
   const a=e.target.closest?.("a[data-rd-href]");
   if(a){ // Markdown 链接：交给系统浏览器打开，不让插件窗口自己导航
     e.preventDefault();
     const url=a.getAttribute("data-rd-href")||"";
     if(/^(https?:\/\/|mailto:)/i.test(url)){
       try{RDCore.getZotero().launchURL(url);}catch(err){rdDebug("launchURL",err);toast("无法打开链接");}
     }
     return;
   }
   click(e).catch(err=>toast("操作失败："+err.message));
 });
 document.addEventListener("change",e=>change(e).catch(err=>toast("操作失败："+err.message)));
 document.addEventListener("input",e=>inputListener(e).catch(err=>toast("操作失败："+err.message)));
 $("#nav-toggle").addEventListener("click",()=>{rd092NavManual=!$("#rd-shell").classList.contains("folded");rd092NavUpdate();rd092Layout();});
 $("#refresh-zotero").addEventListener("click",()=>{if(rdReady&&!rd17Busy&&!rd18Busy&&!$("#rd18-link-form"))refresh().catch(err=>toast(err.message));});
/* 插件版由 bootstrap.js 派发的「定位 Zotero 当前选中条目」事件已移除。 */
 window.addEventListener("close",e=>{
   if(rdAllowClose)return;
   if(rd17Busy||rd18Busy){e.preventDefault();toast("正在保存研究数据，请在保存完成后关闭。");return;}
if(matrixSummaryDirty()&&!confirm("比较结论尚未保存，放弃修改并关闭？")){e.preventDefault();return;} /* close 事件需同步 preventDefault，这里保留系统确认框 */
if($("#rd-matrix-cell-editor")&&!confirm("当前矩阵单元格未保存，放弃编辑并关闭？")){e.preventDefault();return;}
   if(!$("#paper-form")&&!$("#section-note-form")&&!rdSaveFailed&&!rdPendingWrites)return;
   e.preventDefault();
   (async()=>{
     if($("#paper-form"))await savePaper();
     if($("#section-note-form"))await saveSectionNote();
     if(rdSaveFailed||rdPendingWrites)await persist();
     rdAllowClose=true;window.close();
   })().catch(err=>toast("关闭前保存失败："+err.message));
 });
 document.addEventListener("keydown",async e=>{
   if(rd17Busy||rd18Busy){e.preventDefault();return;}
   const undoTyping=e.target.closest?.("input,textarea,select,[contenteditable]");
   if(rdUndo.pending&&!rdUndo.busy&&!undoTyping&&!$("#rd-confirm-root")&&
      (e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&String(e.key).toLowerCase()==="z"){
     const m=D.view==="matrices"&&!$("#modal-root").children.length?selectedMatrix():null;
     if(!m||!matrixHistory(m).undo.length||e.target.closest?.("[data-rd-undo-strip]")){
       e.preventDefault();e.stopPropagation();await rdUndoRun();return;
     }
   }
   if(D.view==="matrices"&&!$("#modal-root").children.length){
     const typing=e.target.closest?.("input,textarea,select,[contenteditable]");
     if(!typing&&rd090.select&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="c"){
       e.preventDefault();try{clipboard(RDCore.matrixTSV(requireMatrixRange(false).map(row=>row.map(c=>c.value))));toast("已复制选中区域");}catch(err){toast(err.message);}return;
     }
     if(!typing&&rd090.select&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="v"){
       e.preventDefault();try{matrixPasteDialog();$("#rd090-paste-form textarea")?.focus();}catch(err){toast(err.message);}return;
     }
     if(!typing&&selectedMatrix()&&(e.ctrlKey||e.metaKey)&&["z","y"].includes(e.key.toLowerCase())&&!$("#rd-matrix-cell-editor")){
       e.preventDefault();try{await matrixUndoRedo(e.key.toLowerCase()==="z"&&!e.shiftKey);}catch(err){toast(err.message);}return;
     }
     if(e.key==="Escape"&&rd090.select){rd090.anchor=rd090.end=null;matrixPaintSelection();return;}
   }
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="s"&&$("#paper-form")){
   e.preventDefault();await savePaper();toast("笔记已保存");
  }
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="s"&&$("#section-note-form")){
    e.preventDefault();await saveSectionNote();toast("小节笔记已保存");return;
  }
  if(e.key==="Escape"&&$("#modal-root").children.length){await closeModal();return;}
  if(e.key==="Escape"&&rd16Session&&!e.target.closest?.("input,select,textarea")){e.preventDefault();await rd16Leave();return;}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="w"){
    e.preventDefault();if($("#rd-matrix-cell-editor")&&!await rdConfirm("当前矩阵单元格未保存，放弃编辑并关闭？"))return;
     if(await closeModal()===false)return;if(rdSaveFailed||rdPendingWrites)await persist();rdAllowClose=true;window.close();return;
  }
  if(e.key==="Enter"&&e.target.closest(".kanban-card"))ideaEditor(e.target.closest(".kanban-card").dataset.id);
 });
 try{
  D.db=await RDCore.load();
  // One-time, verifiable pre-upgrade backup: before any v0.5.0 save overwrites
  // a v0.3/v0.4 data file, keep a byte-for-byte copy under a versioned name.
  if((D.db.__priorSchema||6)<6){
    try{
      const file=await RDCore.backupCurrent("pre-upgrade-v"+(D.db.__priorSchema||1));
      D.db.backups=D.db.backups||[];
      if(file)D.db.backups.push({at:RDCore.formatTime(),file,reason:"升级前自动备份"});
      if(D.db.backups.length>12)D.db.backups=D.db.backups.slice(-12);
    }catch(e){throw Error("升级前备份未成功，为保护原有数据已停止加载："+e.message);}
  }
  delete D.db.__priorSchema;
  if(!D.db.settings?.rd14TemplatesUnified){
    const file=await RDCore.backupCurrent("pre-upgrade-v0.9.9.7-templates");
    if(file){
      D.db.backups=D.db.backups||[];
      D.db.backups.push({at:RDCore.formatTime(),file,reason:"模板统一升级前备份"});
      D.db.backups=D.db.backups.slice(-12);
    }
    if(rd14MigrateTemplates(D.db))await persist();
  }
  rdHydrateMatrixHistory();
  const result=await RDCore.readZoteroItems();
  D.items=result.items;D.errors=result.errors;D.collections=result.collections||[];D.libraries=result.libraries||[];
  D.stale=!!result.stale;D.snapshotAt=result.snapshotAt||null;
  // 初始化搜索索引（异步建立，不阻塞首次渲染）
  try{RDCore.buildIndex(D.db,D.items);}catch(_){}
  render();
  saveState(D.stale?"⚠ 未连接 Zotero · 显示离线快照":"✓ Zotero 已连接 · 数据保存在本地");
  rdReady=true;
  await rdDeliverQueuedExcerpt();
 }catch(e){
  rdDebug("init",e);
  mountHTML($("#rd-content"), `<div class="empty"><div class="empty-symbol">!</div>
   <h3>工作台初始化遇到问题</h3><p>${v(e.message)}</p>
   <p>请重启智研后重试；若仍失败，请先在「导出研究资料」中备份 JSON 数据。</p></div>`);
  saveState("初始化失败");
 }
}
window.addEventListener("load",()=>{
  /* rd-shim.js 需先向主进程取得应用数据目录，之后存储与题录读取才可用。 */
  (window.RD_READY||Promise.resolve()).then(()=>init()).catch(e=>{
    rdDebug("bootstrap",e);
    mountHTML($("#rd-content"),`<div class="empty"><div class="empty-symbol">!</div>
     <h3>工作台启动失败</h3><p>${v(e.message)}</p></div>`);
  });
},{once:true});
return {init,refresh,render,libFiltered};
})();
