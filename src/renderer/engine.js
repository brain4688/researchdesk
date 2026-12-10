/* Research Desk data layer. No changes are written to Zotero item metadata. */
var RDCore = (() => {
  "use strict";
  // v0.5: Universal academic analysis fields. No discipline, technology or
  // industry name is hard-coded. The two legacy keys (aiMeasure /
  // innovationMeasure) are retained ONLY so data saved by v0.3–v0.4 remains
  // readable; their labels are neutral and they are never written to new notes.
  const ANALYSIS_FIELDS = [
    ["question","研究问题"],["theory","理论基础"],
    ["legacyMeasureA","变量测度（旧版字段 A，可忽略）"],
    ["legacyMeasureB","变量测度（旧版字段 B，可忽略）"],["sample","样本与数据"],
    ["model","研究方法与模型"],["identification","识别策略"],
    ["findings","主要研究结论"],["mechanism","作用机制"],
    ["heterogeneity","异质性分析"],["limitations","研究局限与不足"],
    ["inspiration","研究启发"],["usage","综述写作素材"],
    ["next","下一步行动"]
  ];
  const LEGACY_ANALYSIS_KEYS = ["aiMeasure","innovationMeasure"];
  const OLD_HEADERS = [
    "文献编号","论文题目","作者","发表年份","期刊来源","DOI","原文链接",
    "一级分类","归属章节","阅读状态","阅读优先级","关键词",
    ...ANALYSIS_FIELDS.map(x => x[1]),"最后修改"
  ];
  const UNIVERSAL_HEADERS = [
    "文献编号","论文题目","作者","发表年份","期刊来源","DOI","原文链接",
    "自定义分类","综述章节","研究项目","阅读状态","阅读优先级",
    "Zotero 标签","自由笔记","研究问题","理论基础","研究方法",
    "样本与数据","变量测度","计量识别","主要结论","作用机制",
    "异质性分析","研究局限","个人启发","下一步行动","最后修改",
    "Zotero Item Key","Zotero Library ID","摘要"
  ];
  const uid = () => "r" + Date.now().toString(36) + Math.random().toString(36).slice(2,8);
  const emptyDB = () => ({
    schema:6, templates:[], matrices:[], categories:[], projects:[], chapters:[], fields:[],
    sections:[], sectionNotes:{}, sectionPapers:{}, projectPapers:{},
    notes:{}, ideas:[], settings:{view:"list"},
    presets:[],   // v0.9.6: 用户自定义学科预设 [{id,name,fields:[fieldName,...]}]
    matrixHistory:{}, // v0.9.6.4: 矩阵撤销/重做栈 {matrixId:{undo:[tx,...],redo:[tx,...]}}，tx=[{key,field,before,after}]
    trash:[], backups:[],
    updated:""
  });
  const emptyNote = () => ({
    status:"",priority:"",categoryIds:[],chapterIds:[],projectIds:[],
    tags:"",freeText:"",templateId:"",analysis:{},custom:{},excerpts:[],updated:""
  });
  const newIdea = () => ({
    id:uid(),title:"",body:"",stage:"",linkedKeys:[],updated:""
  });
  const ref = p => String(p.libraryID) + ":" + String(p.key);
  const safe = x => String(x == null ? "" : x);
  const formatTime = () => new Date().toISOString();
  const clone = x => JSON.parse(JSON.stringify(x));
  /* 平台外壳由 rd-shim.js 提供（仅含 debug 与 File）。
     独立版不再访问 Zotero 内部对象，文献题录改由 RDLibrary 从 Zotero 本地 API 读取。 */
  function getZotero() {
    const z = window.Zotero;
    if (!z) throw new Error("平台接口未就绪，请重新启动智研。");
    return z;
  }
  const storagePath = () => PathUtils.join(PathUtils.profileDir, "researchdesk-research-data.json");
  // ── 优化 1b：history 单独存储 ─────────────────────────────────────────────
  // 每条笔记最多 20 个版本快照，每个快照约 1~3 KB，积累后会让主文件快速膨胀。
  // 把 history 拆到独立文件后：
  //   · 主文件只含当前状态，大小保持稳定，每次按键保存的序列化更快；
  //   · history 文件只在笔记内容真正变化时才重写（比主文件更新频率低）；
  //   · 两文件各自跟踪指纹，互不干扰。
  // 兼容性：首次加载旧格式文件时，history 仍内嵌在 notes 里，读出后原样保留；
  // 下次保存时自动分离，无需额外迁移步骤。
  const historyPath = () => PathUtils.join(PathUtils.profileDir, "researchdesk-history.json");
  // 把 history 从主文件快照里剥离；返回 { body, historyMap }。
  // body.notes 里的每个 note 已删除 history 字段；historyMap 是 key→histArr 的纯对象。
  function splitSnapshot(snapshot){
    const body=clone(snapshot);
    const historyMap={};
    for(const [key,note] of Object.entries(body.notes||{})){
      if(Array.isArray(note?.history)&&note.history.length>0)historyMap[key]=note.history;
      delete note.history; // 始终从主文件中移除，即使为空
    }
    return {body,historyMap};
  }
  // 统一写文件；优先用 IOUtils.writeUTF8（原子写入），回退到 putContentsAsync。
  async function _writeFile(path,content,z){
    if(typeof IOUtils.writeUTF8==="function")
      await IOUtils.writeUTF8(path,content,{tmpPath:path+".tmp"});
    else await z.File.putContentsAsync(path,content);
  }
  // ── v0.9.6.4：矩阵撤销/重做栈持久化 ──────────────────────────────────────────
  // 撤销栈随主文件一起保存，所以必须限量：每个矩阵最多 MH_MAX_TX 条事务，
  // 且序列化后不超过 MH_MAX_CHARS_PER_MATRIX / MH_MAX_CHARS_TOTAL 个字符；
  // 超出时先丢最旧的撤销记录，再丢最旧的重做记录。内存里的完整栈不受影响，
  // 只有写入磁盘的那份被裁剪。
  const MH_MAX_TX=20, MH_MAX_CHARS_PER_MATRIX=250000, MH_MAX_CHARS_TOTAL=1000000;
  function cleanMatrixTx(tx){
    if(!Array.isArray(tx)||!tx.length||tx.length>10000)return null;
    const out=[];
    for(const c of tx){
      if(!c||typeof c!=="object"||typeof c.key!=="string"||typeof c.field!=="string"||!c.key||!c.field)return null;
      out.push({key:c.key,field:c.field,before:safe(c.before),after:safe(c.after)});
    }
    return out;
  }
  // source: {matrixId:{undo,redo}}（普通对象）；matrixIds: 仍然存在的矩阵 id 列表。
  // 既用于加载时校验磁盘数据，也用于保存前裁剪内存数据。结构非法的事务整条丢弃。
  function packMatrixHistory(source,matrixIds){
    const result={};let total=0;
    if(!source||typeof source!=="object"||Array.isArray(source))return result;
    for(const id of matrixIds||[]){
      const h=source[id];if(!h||typeof h!=="object")continue;
      const pick=list=>(Array.isArray(list)?list:[]).map(cleanMatrixTx).filter(Boolean).slice(-MH_MAX_TX);
      const undo=pick(h.undo),redo=pick(h.redo);
      const size=tx=>JSON.stringify(tx).length;
      let used=undo.reduce((n,t)=>n+size(t),0)+redo.reduce((n,t)=>n+size(t),0);
      const limit=Math.min(MH_MAX_CHARS_PER_MATRIX,MH_MAX_CHARS_TOTAL-total);
      while(used>limit&&(undo.length||redo.length)){
        used-=size(undo.length?undo.shift():redo.shift());
      }
      if(!undo.length&&!redo.length)continue;
      result[id]={undo,redo};total+=used;
    }
    return result;
  }
  function validateDB(d) {
    const clean = emptyDB();
    if (!d || typeof d!=="object" || Array.isArray(d)) throw new Error("备份数据的结构无效");
    for (const k of ["categories","projects","chapters","fields","ideas","templates","matrices"]) {
      clean[k]=Array.isArray(d[k])?d[k].filter(x=>x&&typeof x==="object"): [];
    }
    if(Number(d.schema||1)>6)throw new Error("数据来自更新版本，请勿用旧版本覆盖。");
    clean.notes=d.notes && typeof d.notes==="object" && !Array.isArray(d.notes)?d.notes:{};
    clean.sections=Array.isArray(d.sections)?d.sections.filter(x=>x&&typeof x==="object"):[];
    clean.sectionNotes=d.sectionNotes && typeof d.sectionNotes==="object" && !Array.isArray(d.sectionNotes)?d.sectionNotes:{};
    clean.sectionPapers=d.sectionPapers && typeof d.sectionPapers==="object" && !Array.isArray(d.sectionPapers)?d.sectionPapers:{};
    clean.projectPapers=d.projectPapers && typeof d.projectPapers==="object" && !Array.isArray(d.projectPapers)?d.projectPapers:{};
    clean.settings=d.settings&&typeof d.settings==="object"?d.settings:{view:"list"};
    clean.updated=safe(d.updated);
    // v0.5: soft-delete bin and migration ledger. Absent in older files.
    clean.trash=Array.isArray(d.trash)?d.trash.filter(x=>x&&typeof x==="object"):[];
    clean.backups=Array.isArray(d.backups)?d.backups.filter(x=>x&&typeof x==="object"):[];
    // v0.9.6: 用户自定义预设。旧文件无此字段，默认空数组。
    clean.presets=Array.isArray(d.presets)?d.presets.filter(x=>x&&typeof x==="object"&&x.id&&x.name):[];
    // v0.9.6.4: 矩阵撤销/重做栈。旧文件无此字段，默认空对象；只保留仍存在的矩阵。
    clean.matrixHistory=packMatrixHistory(d.matrixHistory,clean.matrices.map(m=>m.id));

    // v0.4 -> v0.5 lossless migration of discipline-specific analysis keys.
    // Old values are NEVER dropped: they are copied into neutral legacy slots
    // while the original keys remain intact in every saved note.
    for(const [key,note] of Object.entries(clean.notes)){
      if(!note||typeof note!=="object")continue;
      note.analysis=note.analysis&&typeof note.analysis==="object"?note.analysis:{};
      if(note.analysis.aiMeasure && !note.analysis.legacyMeasureA)
        note.analysis.legacyMeasureA=note.analysis.aiMeasure;
      if(note.analysis.innovationMeasure && !note.analysis.legacyMeasureB)
        note.analysis.legacyMeasureB=note.analysis.innovationMeasure;
    }

    // One-time lossless migration of the old *flat* chapter list to a
    // clearly labelled project. Never guess which of the user's existing
    // project(s) the old chapter headings belonged to.
    if (!clean.sections.length && clean.chapters.length) {
      const legacyProjectID="rd-legacy-outline";
      if(!clean.projects.some(x=>x.id===legacyProjectID)) {
        clean.projects.push({id:legacyProjectID,name:"旧版综述章节（待整理）",
          description:"从 0.2 版迁移；可以重命名，原来的阅读笔记仍在「我的笔记」中。"});
      }
      for(const ch of clean.chapters){
        clean.sections.push({id:ch.id,projectId:legacyProjectID,
          parentId:ch.parentId||"",name:ch.name||"未命名章节",order:clean.sections.length,
          fields:[],intro:""});
      }
      for(const [paperRef,note] of Object.entries(clean.notes)){
        for(const secID of note.chapterIds||[]){
          if(!clean.sectionPapers[secID])clean.sectionPapers[secID]=[];
          if(!clean.sectionPapers[secID].includes(paperRef))clean.sectionPapers[secID].push(paperRef);
        }
      }
    }
    for(const section of clean.sections) {
      if(!Array.isArray(section.fields))section.fields=[];
      if(!section.parentId)section.parentId="";
      if(!section.projectId)section.projectId="";
    }
    return clean;
  }
  async function load() {
    const path=storagePath(), z=getZotero();
    if (!(await IOUtils.exists(path))) return emptyDB();
    const text=await z.File.getContentsAsync(path);
    let parsed;
    try {parsed=JSON.parse(text);}
    catch (e) {throw new Error("研究数据文件读取异常，已停止自动保存以防覆盖：" + e.message + "。请在导出与备份模块恢复备份。");}
    // Remember the on-disk schema so the UI can make a verifiable, one-time
    // pre-upgrade backup before any v0.5.0 save overwrites the old file.
    const priorSchema=Number(parsed.schema||1);
    const db=validateDB(parsed);
    db.__priorSchema=priorSchema;
    // 合并独立 history 文件（若存在）。旧格式文件的 history 已内嵌在 notes 里，
    // 不存在 history 文件时保持原样。history 文件存在时以其为准（覆盖内嵌值），
    // 因为它是上次 save() 之后的最新状态。
    const hPath=historyPath();
    if(await IOUtils.exists(hPath)){
      try{
        const histText=await z.File.getContentsAsync(hPath);
        const histData=JSON.parse(histText);
        if(histData&&typeof histData==="object"&&!Array.isArray(histData)){
          for(const [key,hist] of Object.entries(histData)){
            if(db.notes[key]&&Array.isArray(hist)&&hist.length>0)
              db.notes[key].history=hist;
          }
        }
      }catch(e){/* history 文件损坏时静默跳过；本次会话无笔记历史，不影响当前数据 */}
    }
    return db;
  }
  let writeQueue=Promise.resolve();
  const DATA_VERSION="v0.9.6";
  // ── 优化 1：备份节流 ────────────────────────────────────────────────────────
  // 自动保存时，每次都创建备份会在 Zotero 配置目录产生大量文件，并显著增加
  // 每次按键保存的 I/O 开销。新策略：
  //   · 手动操作（tag !== "autosave"）：始终备份，与原行为一致。
  //   · 自动保存：会话内首次保存时备份一次；之后每小时至多备份一次。
  // 此外，在序列化内容进入写队列之前先做字符串比对：若与上次成功写入的
  // 内容完全相同（排除 updated 时间戳），则直接跳过写入，避免无意义的 I/O。
  let _sessionFirstAutosave = true;
  let _lastAutoBackupMs     = 0;
  let _lastWrittenBody      = "";   // 主文件内容指纹（不含 updated 字段）
  let _lastWrittenHistory   = "";   // history 文件内容指纹
  const AUTO_BACKUP_INTERVAL = 60 * 60 * 1000; // 1 小时
  function backupName(tag){
    const stamp=new Date().toISOString().replace(/[:.]/g,"-")+"-"+uid();
    return `researchdesk-backup-${DATA_VERSION}-${tag}-${stamp}.json`;
  }
  // Keep at most MAX_BACKUPS rolling copies so the profile does not grow forever.
  // History backups （-history.json 后缀）不单独计数，但受主备份剪枝隐性限制。
  const MAX_BACKUPS=12;
  async function pruneBackups(z){
    try{
      const entries=await IOUtils.getChildren(PathUtils.profileDir);
      // 使用动态版本号，避免版本升级后正则失效
      const escapedVer=DATA_VERSION.replace(/\./g,"\\.");
      const pat=new RegExp("researchdesk-backup-"+escapedVer+"-(?!pre-upgrade).*(?<!-history)\\.json$");
      const mine=entries.map(p=>typeof p==="string"?p:p.path).filter(Boolean)
        .filter(p=>pat.test(p))
        .sort((a,b)=>b.localeCompare(a));
      for(const extra of mine.slice(MAX_BACKUPS))await IOUtils.remove(extra,{ignoreAbsent:true});
    }catch(e){/* pruning is best-effort */}
  }
  // Creates an explicit, verifiable backup of the current on-disk data.
  // Returns the backup file path, or "" when there was nothing to back up.
  // 同时备份 history 文件（非关键，失败不影响主备份结果）。
  async function backupCurrent(tag="manual"){
    const path=storagePath(),z=getZotero();
    if(!(await IOUtils.exists(path)))return "";
    const target=PathUtils.join(PathUtils.profileDir,backupName(tag));
    const content=await z.File.getContentsAsync(path);
    if(!content||String(content).length<2)return "";
    await z.File.putContentsAsync(target,content);
    // Verify the copy really exists and is non-empty before reporting success.
    if(!(await IOUtils.exists(target))||await z.File.getContentsAsync(target)!==content)
      throw new Error("备份文件校验失败："+target);
    // 同步备份 history 文件（非关键，单独 try/catch）
    try{
      const hPath=historyPath();
      if(await IOUtils.exists(hPath)){
        const hContent=await z.File.getContentsAsync(hPath);
        if(hContent&&String(hContent).length>2){
          const hTarget=target.replace(/\.json$/,"-history.json");
          await z.File.putContentsAsync(hTarget,hContent);
        }
      }
    }catch(e){}
    await pruneBackups(z);
    return target;
  }
  function save(data,{tag="autosave",protectHistory=false}={}) {
    // Chain writes to avoid out-of-order overwrites when users edit quickly.
    const snapshot=clone(data);
    snapshot.updated=formatTime();
    // 分离 history：主文件只含当前状态，history 写入独立文件。
    // 好处：主文件体积稳定，指纹计算更快；两文件独立按需写入，
    // 仅主体变化时不触发 history 写入，仅 history 变化时不触发主文件写入。
    const {body,historyMap}=splitSnapshot(snapshot);
    // 指纹对比时排除 updated 时间戳，避免无意义写入。
    const {updated:_u,...bodyForFP}=body;
    const bodyStr=JSON.stringify(bodyForFP);
    const histStr=JSON.stringify(historyMap);
    if(!protectHistory&&tag==="autosave"&&bodyStr===_lastWrittenBody&&histStr===_lastWrittenHistory)return writeQueue;
    const bodyChanged=bodyStr!==_lastWrittenBody;
    const histChanged=histStr!==_lastWrittenHistory;
    _lastWrittenBody=bodyStr;
    _lastWrittenHistory=histStr;
    writeQueue=writeQueue.catch(()=>{}).then(async()=>{
      const path=storagePath(), z=getZotero();
      if(protectHistory){
        // Import-specific transaction: verify the history before changing the main file.
        // Read both old files first so a failed write can be rolled back.
        const hp=historyPath(),oldBody=await IOUtils.exists(path)?await z.File.getContentsAsync(path):null,
          oldHistory=await IOUtils.exists(hp)?await z.File.getContentsAsync(hp):null;
        await backupCurrent(tag);
        const writeVerified=async(p,content)=>{
          await _writeFile(p,content,z);
          if(!(await IOUtils.exists(p))||await z.File.getContentsAsync(p)!==content)throw Error("文件写入校验失败："+p);
        };
        const restore=async(p,content)=>{
          if(content===null){if(await IOUtils.exists(p))await IOUtils.remove(p);}
          else await writeVerified(p,content);
        };
        let historyAttempted=false,bodyAttempted=false;
        try{
          historyAttempted=true;await writeVerified(hp,histStr);
          bodyAttempted=true;await writeVerified(path,JSON.stringify(body));
        }catch(err){
          const failures=[];
          if(bodyAttempted)try{await restore(path,oldBody);}catch(x){failures.push(x.message);}
          if(historyAttempted)try{await restore(hp,oldHistory);}catch(x){failures.push(x.message);}
          if(failures.length)throw Error("导入保存失败，磁盘回滚未完全成功；请检查磁盘权限并使用导入前备份。"+err.message+"；"+failures.join("；"));
          throw Error("导入保存失败，已恢复导入前文件："+err.message);
        }
        return;
      }
      // 备份策略：手动操作始终备份；自动保存仅在会话首次或超过 1 小时时备份。
      const isAuto=tag==="autosave";
      const shouldBackup=!isAuto||_sessionFirstAutosave||
        (Date.now()-_lastAutoBackupMs>=AUTO_BACKUP_INTERVAL);
      if(shouldBackup){
        await backupCurrent(tag);
        if(isAuto){_sessionFirstAutosave=false;_lastAutoBackupMs=Date.now();}
      }
      // 主文件：紧凑格式（不缩进），因去掉 history 体积已显著减小。
      if(bodyChanged){
        const content=JSON.stringify(body);
        await _writeFile(path,content,z);
        if(await z.File.getContentsAsync(path)!==content)throw Error("数据写入校验失败");
        if(!(await IOUtils.exists(path)))throw new Error("研究数据写入后未找到文件，请检查磁盘权限。");
      }
      // History 文件：非关键数据，失败不抛出以免影响主流程。
      if(histChanged){
        try{
          await _writeFile(historyPath(),JSON.stringify(historyMap),z);
        }catch(e){/* history 写入失败不影响当前数据安全 */}
      }
    });
    if(protectHistory)writeQueue=writeQueue.catch(err=>{
      if(_lastWrittenBody===bodyStr&&_lastWrittenHistory===histStr){_lastWrittenBody=null;_lastWrittenHistory=null;}
      throw err;
    });
    return writeQueue;
  }
  function normalizeNote(n) {
    return {...emptyNote(),...(n||{}),
      analysis:{...((n||{}).analysis||{})},custom:{...((n||{}).custom||{})},
      excerpts:Array.isArray((n||{}).excerpts)?[...(n||{}).excerpts]:[],
      categoryIds:[...((n||{}).categoryIds||[])],chapterIds:[...((n||{}).chapterIds||[])],
      projectIds:[...((n||{}).projectIds||[])]};
  }
  // v0.7: Zotero-reader excerpt pipeline. A reader selection becomes an
  // excerpt {id,text,page,comment,source,at}; the user classifies it into
  // "excerpt" (kept in the pool), an analysis field, a custom field, or a
  // section note. Pure function so it can be tested outside the UI.
  function applyExcerpt(db,key,excerpt,target){
    const n=normalizeNote(db.notes[key]||{});
    const dedup=excerpt.annotationRef&&((n.importedAnnotations||[]).includes(excerpt.annotationRef)||
      n.excerpts.some(e=>e.annotationRef===excerpt.annotationRef));
    if(dedup&&!excerpt.reclassifying)return n;
    if(excerpt.reclassifying)n.excerpts=n.excerpts.filter(e=>e.id!==excerpt.id);
    if(excerpt.annotationRef)n.importedAnnotations=[...new Set([...(n.importedAnnotations||[]),excerpt.annotationRef])];
    const stamp=excerpt.page?("——摘录（第"+excerpt.page+"页）"):"——摘录";
    const block=(excerpt.comment?("【批注】"+excerpt.comment+"\n"):"")+
      excerpt.text+"\n"+stamp;
    if(!target||target.type==="excerpt"){
      n.excerpts=n.excerpts||[];
      n.excerpts.push({annotationRef:excerpt.annotationRef||"",attachmentKey:excerpt.attachmentKey||"",
        position:excerpt.position||"",id:excerpt.id||uid(),text:excerpt.text,page:excerpt.page||"",
        comment:excerpt.comment||"",source:excerpt.source||"reader",at:excerpt.at||formatTime()});
    }else if(target.type==="analysis"&&target.field){
      n.analysis[target.field]=String(n.analysis[target.field]||"").trim();
      n.analysis[target.field]=(n.analysis[target.field]?n.analysis[target.field]+"\n\n":"")+block;
    }else if(target.type==="custom"&&target.field){
      n.custom[target.field]=String(n.custom[target.field]||"").trim();
      n.custom[target.field]=(n.custom[target.field]?n.custom[target.field]+"\n\n":"")+block;
    }else if(target.type==="section"&&target.section){
      const id=sectionNoteID(target.section,key);
      const sn=db.sectionNotes[id]||{text:"",values:{},updated:""};
      sn.text=String(sn.text||"").trim();
      sn.text=(sn.text?sn.text+"\n\n":"")+block;
      sn.updated=formatTime();
      db.sectionNotes[id]=sn;
    }else{
      throw new Error("未知的摘录归类目标");
    }
    updateNote(db,key,n);
    return db.notes[key]||n;
  }
  /* ── 文献题录：改由 RDLibrary 从 Zotero 本地 API 读取 ─────────────────────
     独立版不再持有 Zotero 内部对象，因此 itemField / getAuthor / buildItem
     以及 selectedRef / selectedCollectionID / activateItem / openPDF 全部移除。
     条目结构由 src/main/library.js 生成，字段与插件版保持兼容，
     唯一差别是集合关联改用 8 位 key（collectionKeys / parentKey）。 */
  async function readZoteroItems(){
    if(!window.RDLibrary) throw new Error("文献库适配器未就绪，请重新启动智研。");
    return await window.RDLibrary.readLibrary();
  }
  /* 独立版没有 Zotero 主窗口句柄，「在 Zotero 中定位」与「打开 PDF」均不可用。
     保留空实现，避免界面层任何遗留调用抛错。 */
  async function activateItem(){ return false; }
  async function openPDF(){ return false; }
  /* 集合标识由数字内部 ID 改为 key：返回目标集合及其全部后代集合的 key 集合。 */
  function descendantsOf(collections,key){
    const result=new Set([String(key)]);
    let again=true;
    while(again){again=false;for(const c of collections){
      if(c.parentKey!=null && result.has(c.parentKey) && !result.has(c.key)) {
        result.add(c.key);again=true;
      }
    }}
    return result;
  }
  function names(ids,records){
    return (ids||[]).map(id=>(records||[]).find(x=>x.id===id)?.name||"").filter(Boolean).join("；");
  }
  function getRow(p,n,db,legacy){
    const a=n.analysis||{},nm=key=>safe(a[key]||"");
    const vals=legacy?[
      ref(p),p.title,p.authors,p.year,p.journal,p.doi,p.url,
      names(n.categoryIds,db.categories),names(n.chapterIds,db.chapters),
      n.status,n.priority,p.tags.join("；"),
      ...ANALYSIS_FIELDS.map(x=>nm(x[0])),
      n.updated||""
    ]:[
      ref(p),p.title,p.authors,p.year,p.journal,p.doi,p.url,
      names(n.categoryIds,db.categories),names(n.chapterIds,db.chapters),
      names(n.projectIds,db.projects),n.status,n.priority,p.tags.join("；"),
      n.freeText,nm("question"),nm("theory"),nm("model"),nm("sample"),
      [nm("legacyMeasureA"),nm("legacyMeasureB")].filter(Boolean).join("；"),
      nm("identification"),nm("findings"),nm("mechanism"),
      nm("heterogeneity"),nm("limitations"),nm("inspiration"),nm("next"),
      n.updated||"",p.key,p.libraryID,p.abstract
    ];
    return vals.map(safe);
  }
  function sheetRows(items,db,legacy=false,onlyRead=false) {
    const visible=onlyRead?items.filter(p=>!!db.notes[ref(p)]):items;
    const heads=legacy?[...OLD_HEADERS]:[...UNIVERSAL_HEADERS];
    // Extra custom fields appear after the old columns, preserving the old template order.
    heads.push(...db.fields.map(x=>"自定义："+x.name));
    if (legacy)heads.push("Zotero Item Key","Zotero Library ID","自由笔记","研究项目","摘要");
    return [heads,...visible.map(p=>{
      const n=normalizeNote(db.notes[ref(p)]);
      const row=getRow(p,n,db,legacy);
      row.push(...db.fields.map(x=>safe(n.custom[x.id])));
      if(legacy)row.push(p.key,String(p.libraryID),n.freeText,names(n.projectIds,db.projects),p.abstract);
      return row;
    })];
  }
  function exportSheets(items,db,legacy=false,onlyRead=false) {
    return [
      ["文献库",sheetRows(items,db,legacy,onlyRead)],
      ["自定义分类",[["分类编号","分类名称","上级分类编号"],...db.categories.map(x=>[x.id,x.name,x.parentId||""])]],
      ["研究项目",[["项目编号","项目名称","说明"],...db.projects.map(x=>[x.id,x.name,x.description||""])]],
      ["综述章节",[["章节编号","章节标题","上级章节编号"],...db.chapters.map(x=>[x.id,x.name,x.parentId||""])]],
      ["研究选题",[["线索编号","研究想法","笔记内容","推进状态","关联文献","最后修改"],...db.ideas.map(x=>[x.id,x.title,x.body,x.stage||"", (x.linkedKeys||[]).join("；"),x.updated||""])]],
      ["字段设置",[["字段编号","字段名称","字段类型","可选值"],...db.fields.map(x=>[x.id,x.name,x.type||"text",(x.options||[]).join("；")])]]
    ];
  }
  function csv(rows) {
    // BOM for Excel/WPS Chinese UTF-8 compatibility; escape formula-like data.
    return "\ufeff" + rows.map((row,i)=>row.map(v=>{
      let t=safe(v);
      if(i>0 && /^[ \t\r\n]*[=+\-@]/.test(t))t="'"+t;
      return '"'+t.replace(/"/g,'""')+'"';
    }).join(",")).join("\r\n");
  }
  function parseCSV(s) {
    s=s.replace(/^\ufeff/,"");
    const rows=[],row=[];let field="",inQuotes=false;
    for(let i=0;i<s.length;i++){
      const c=s[i];
      if(inQuotes){
        if(c==='"'&&s[i+1]==='"'){field+='"';i++;}
        else if(c==='"')inQuotes=false;
        else field+=c;
      } else if(c==='"'){inQuotes=true;}
      else if(c===','){row.push(field);field="";}
      else if(c==='\r'||c==='\n'){
        if(c==='\r'&&s[i+1]==='\n')i++;
        row.push(field);rows.push(row.splice(0));field="";
      }else field+=c;
    }
    if(field||row.length){row.push(field);rows.push(row.splice(0));}
    return rows;
  }
  function mapImport(rows,items,db){
    if(!rows?.length)throw new Error("导入文件中没有表头");
    const header=rows[0].map(x=>safe(x).trim());
    const index=(...names)=>header.findIndex(x=>names.includes(x));
    const titleC=index("论文题目","文献题名","文章标题","文献标题","题目","标题","Title","title");
    const doiC=index("DOI","doi");const keyC=index("Zotero Item Key","Item Key","Zotero Key");
    const libraryC=index("Zotero Library ID","Library ID");
    const refC=index("文献编号");
    if(titleC<0 && doiC<0 && keyC<0 && refC<0)throw new Error("无法识别标题、DOI 或 Zotero 编号列，无法安全匹配 Zotero 条目");
    const byRef=new Map(items.map(p=>[ref(p),p]));
    const byDOI=new Map(),byTitle=new Map();
    for(const p of items){
      let doi=p.doi.toLowerCase().replace(/^https?:\/\/doi.org\//,"").trim();
      let title=p.title.replace(/\s+/g,"").toLowerCase();
      if(doi){if(!byDOI.has(doi))byDOI.set(doi,[]);byDOI.get(doi).push(p);}
      if(title){if(!byTitle.has(title))byTitle.set(title,[]);byTitle.get(title).push(p);}
    }
    let matched=0,missing=0,ambiguous=0;
    const update={};
    const mapFields={
      "研究问题":"question","理论基础":"theory","人工智能测度":"aiMeasure",
      "企业创新测度":"innovationMeasure","样本与数据":"sample",
      "计量模型与方法":"model","研究方法":"model",
      "内生性与识别策略":"identification","计量识别":"identification",
      "主要研究结论":"findings","主要结论":"findings",
      "作用机制":"mechanism","异质性分析":"heterogeneity",
      "识别局限与研究不足":"limitations","研究局限":"limitations",
      "我的研究启发":"inspiration","个人启发":"inspiration",
      "预备用于综述的论点":"usage","下一步行动":"next"
    };
    const categoriesToAdd=[],chaptersToAdd=[],projectsToAdd=[];
    for(const r of rows.slice(1)){
      if(!r.length||r.every(v=>!safe(v).trim()))continue;
      let found=null;
      let id=(refC>=0?safe(r[refC]):"").trim();
      if(byRef.has(id))found=byRef.get(id);
      if(!found && keyC>=0 && libraryC>=0){
        const key=`${safe(r[libraryC]).trim()}:${safe(r[keyC]).trim()}`;
        found=byRef.get(key)||null;
      }
      if(!found && doiC>=0 && r[doiC]){
        let doi=safe(r[doiC]).toLowerCase().replace(/^https?:\/\/doi.org\//,"").trim();
        const hits=byDOI.get(doi)||[];
        if(hits.length===1)found=hits[0];
        else if(hits.length>1){ambiguous++;continue;}
      }
      if(!found && titleC>=0 && r[titleC]){
        const hits=byTitle.get(safe(r[titleC]).replace(/\s+/g,"").toLowerCase())||[];
        if(hits.length===1)found=hits[0];
        else if(hits.length>1){ambiguous++;continue;}
      }
      if(!found){missing++;continue;}
      let k=ref(found),n=normalizeNote(update[k]||db.notes[k]),hasUpdate=false;
      for(let j=0;j<header.length;j++){
        let val=safe(r[j]).trim();if(!val)continue;
        const h=header[j];
        if(mapFields[h]){
          n.analysis[mapFields[h]]=val;hasUpdate=true;
        }
        else if(h==="自由笔记"){n.freeText=val;hasUpdate=true;}
        else if(["阅读状态","阅读进度"].includes(h)){n.status=val;hasUpdate=true;}
        else if(["阅读优先级","重要程度"].includes(h)){n.priority=val;hasUpdate=true;}
        else if(h.startsWith("自定义：")){
          let fieldName=h.slice(4);
          let f=db.fields.find(x=>x.name===fieldName);
          if(!f){f={id:uid(),name:fieldName,type:"text",options:[]};db.fields.push(f);}
          n.custom[f.id]=val;hasUpdate=true;
        }
        else if(["一级分类","自定义分类"].includes(h)){
          for(const name of val.split(/[；;,]/).map(x=>x.trim()).filter(Boolean)){
            let cat=db.categories.find(x=>x.name===name);
            if(!cat){cat={id:uid(),name,parentId:""};db.categories.push(cat);categoriesToAdd.push(name);}
            if(!n.categoryIds.includes(cat.id))n.categoryIds.push(cat.id);
          }
          hasUpdate=true;
        }
        else if(["归属章节","综述章节"].includes(h)){
          for(const name of val.split(/[；;]/).map(x=>x.trim()).filter(Boolean)){
            let ch=db.chapters.find(x=>x.name===name);
            if(!ch){ch={id:uid(),name,parentId:""};db.chapters.push(ch);chaptersToAdd.push(name);}
            if(!n.chapterIds.includes(ch.id))n.chapterIds.push(ch.id);
          }
          hasUpdate=true;
        }
        else if(h==="研究项目"){
          for(const name of val.split(/[；;]/).map(x=>x.trim()).filter(Boolean)){
            let pro=db.projects.find(x=>x.name===name);
            if(!pro){pro={id:uid(),name,description:""};db.projects.push(pro);projectsToAdd.push(name);}
            if(!n.projectIds.includes(pro.id))n.projectIds.push(pro.id);
          }
          hasUpdate=true;
        }
      }
      if(hasUpdate){
        n.updated=formatTime();update[k]=n;matched++;
      }
    }
    Object.assign(db.notes,update);
    return {matched,missing,ambiguous,newCategories:categoriesToAdd.length,newChapters:chaptersToAdd.length,newProjects:projectsToAdd.length};
  }

  const cleanRef = refText => safe(refText);
  const sectionNoteID = (sectionID,paperRef) => `${sectionID}|${paperRef}`;
  function sectionNote(db,sectionID,paperRef) {
    const data=db.sectionNotes?.[sectionNoteID(sectionID,paperRef)]||{};
    return {text:safe(data.text),values:data.values&&typeof data.values==="object"?data.values:{},
      updated:safe(data.updated)};
  }
  function sectionPath(db, sectionID) {
    const visited=new Set(),names=[];
    let node=db.sections.find(s=>s.id===sectionID);
    while(node&&!visited.has(node.id)){
      visited.add(node.id);names.unshift(node.name);
      node=db.sections.find(s=>s.id===node.parentId);
    }
    return names.join(" / ");
  }

  // v0.9.10.1 — chapter associations. All changes are staged, never mutate input.
  function sectionLinkGroups(db,paperRef){
    const linked=new Set(Object.entries(db.sectionPapers||{}).filter(([id,refs])=>Array.isArray(refs)&&refs.includes(paperRef)).map(([id])=>id));
    const groups=[];
    for(const project of db.projects||[]){
      if(project.archived)continue;
      const sections=(db.sections||[]).filter(s=>s.projectId===project.id);
      const byId=new Map(sections.map(s=>[s.id,s]));
      // Archived branches are not offered as active destinations.
      function active(s){
        const seen=new Set();
        for(let n=s;n; n=byId.get(n.parentId)){
          if(n.archived||seen.has(n.id))return false;
          seen.add(n.id);
        }
        return true;
      }
      const eligible=sections.filter(active), ids=new Set(eligible.map(s=>s.id)),children=new Map();
      for(const s of eligible){
        const parent=ids.has(s.parentId)?s.parentId:"";
        if(!children.has(parent))children.set(parent,[]);
        children.get(parent).push(s);
      }
      for(const list of children.values())list.sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0));
      const nodes=[];
      function walk(s,ancestors,names){
        const path=[...names,s.name||"未命名章节"];
        nodes.push({id:s.id,name:s.name||"未命名章节",path:path.join(" / "),ancestors:[...ancestors],depth:ancestors.length,
          linked:linked.has(s.id),hasChildren:!!children.get(s.id)?.length});
        for(const child of children.get(s.id)||[])walk(child,[...ancestors,s.id],path);
      }
      for(const root of children.get("")||[])walk(root,[],[]);
      if(nodes.length)groups.push({id:project.id,name:project.name||"未命名论文项目",nodes});
    }
    return groups;
  }
  function stageSectionLinkMaps(db){
    return {...db,sectionPapers:{...(db.sectionPapers||{})},projectPapers:{...(db.projectPapers||{})},
      sectionNotes:{...(db.sectionNotes||{})},trash:[...(db.trash||[])]};
  }
  function addSectionLink(staged,sec,paperRef){
    staged.sectionPapers[sec.id]=[...new Set([...(staged.sectionPapers[sec.id]||[]),paperRef])];
    staged.projectPapers[sec.projectId]=[...new Set([...(staged.projectPapers[sec.projectId]||[]),paperRef])];
  }
  function stageSectionLinks(db,paperRef,sectionIDs){
    if(typeof paperRef!=="string"||!paperRef||!Array.isArray(sectionIDs))throw Error("文献或章节选择无效。");
    const eligible=new Set(sectionLinkGroups(db,paperRef).flatMap(g=>g.nodes.map(n=>n.id)));
    const ids=[...new Set(sectionIDs)],added=[];
    if(!ids.length)throw Error("请至少选择一个新章节。");
    // Validate all destinations before changing any of them.
    if(ids.some(id=>!eligible.has(id)))throw Error("部分章节已删除、归档或不可用，请重新打开选择器。");
    const staged=stageSectionLinkMaps(db);
    for(const id of ids){
      const sec=db.sections.find(s=>s.id===id);
      if((staged.sectionPapers[id]||[]).includes(paperRef))continue;
      addSectionLink(staged,sec,paperRef);added.push(id);
    }
    return {db:staged,added};
  }
  function stageSectionUnlink(db,paperRef,sectionID,paperTitle=""){
    const sec=(db.sections||[]).find(s=>s.id===sectionID);
    if(!sec||!(db.sectionPapers?.[sectionID]||[]).includes(paperRef))throw Error("该章节关联已不存在。");
    const staged=stageSectionLinkMaps(db),noteID=sectionNoteID(sectionID,paperRef);
    const record={sectionID,projectID:sec.projectId,paperRef,note:staged.sectionNotes[noteID]===undefined?null:clone(staged.sectionNotes[noteID])};
    const entry={id:uid(),kind:"sectionLink",name:(paperTitle||paperRef)+" · "+sectionPath(db,sectionID),at:formatTime(),record};
    staged.sectionPapers[sectionID]=(staged.sectionPapers[sectionID]||[]).filter(key=>key!==paperRef);
    // Active section matrices also include sectionNotes, so move any note to
    // the recoverable trash rather than leave a phantom membership.
    delete staged.sectionNotes[noteID];
    staged.trash.unshift(entry);
    // Project membership is independent; do not remove it or touch other links.
    return {db:staged,entry};
  }
  function stageRestoreSectionLink(db,trashID){
    const entry=(db.trash||[]).find(t=>t.id===trashID&&t.kind==="sectionLink"),r=entry?.record;
    if(!r||typeof r.paperRef!=="string"||!r.paperRef)throw Error("找不到可恢复的章节关联。");
    const sec=(db.sections||[]).find(s=>s.id===r.sectionID);
    if(!sec||!(db.projects||[]).some(p=>p.id===sec.projectId))throw Error("请先还原原论文项目或章节。");
    const noteID=sectionNoteID(sec.id,r.paperRef),current=db.sectionNotes?.[noteID];
    // A newly written section note must never be overwritten by restore.
    if(r.note!=null&&current!=null&&JSON.stringify(current)!==JSON.stringify(r.note)){
      const hasContent=safe(current.text).trim()||Object.values(current.values||{}).some(x=>safe(x).trim());
      if(hasContent)throw Error("该章节已有新的小节笔记。请先处理当前笔记，避免覆盖。");
    }
    const staged=stageSectionLinkMaps(db);
    addSectionLink(staged,sec,r.paperRef);
    if(r.note!=null)staged.sectionNotes[noteID]=clone(r.note);
    staged.trash=staged.trash.filter(t=>t.id!==trashID);
    return {db:staged,paperRef:r.paperRef,sectionID:sec.id};
  }

  function allSavedPaperRefs(db) {
    const values=new Set(Object.keys(db.notes||{}));
    for(const refs of Object.values(db.sectionPapers||{}))for(const r of refs||[])values.add(r);
    for(const k of Object.keys(db.sectionNotes||{})){
      const idx=k.indexOf("|");if(idx>=0)values.add(k.slice(idx+1));
    }
    return values;
  }
  const papersByRef=items=>new Map(items.map(p=>[ref(p),p]));
  function exportSavedNotes(items,db,scope={}) {
    const map=papersByRef(items);
    const perSection=[];
    const sections=db.sections||[];
    const projectName=id=>db.projects.find(x=>x.id===id)?.name||"未关联项目";
    const allFields=[];
    for(const s of sections)for(const f of s.fields||[]) {
      if(!allFields.some(x=>x.id===f.id))allFields.push(f);
    }
    const h=["项目","综述章节路径","Zotero 文献编号","论文题目","作者","年份",
      "Zotero 文件夹","章节笔记正文","最近修改",...allFields.map(f=>"章节字段："+f.name)];
    perSection.push(h);
    const scoped=sections.filter(s=>!scope.projectId||s.projectId===scope.projectId);
    for(const s of scoped){
      const refs=new Set(db.sectionPapers?.[s.id]||[]);
      for(const k of Object.keys(db.sectionNotes||{})){
        if(k.startsWith(s.id+"|"))refs.add(k.slice(s.id.length+1));
      }
      for(const paperRef of refs){
        if(scope.paperRefs && !scope.paperRefs.has(paperRef))continue;
        const p=map.get(paperRef);const n=sectionNote(db,s.id,paperRef);
        const folder=p? ((p.collectionKeys||[]).map(k=>scope.collections?.find(c=>c.key===k)?.name||"").filter(Boolean).join("；")):"";
        perSection.push([projectName(s.projectId),sectionPath(db,s.id),paperRef,
          p?.title||"[Zotero 原文献已移除]",p?.authors||"",p?.year||"",folder,
          n.text,n.updated,...allFields.map(f=>safe(n.values[f.id]))]);
      }
    }
    const customFields=[...db.fields];
    const known=new Set(customFields.map(f=>f.id));
    for(const n of Object.values(db.notes))for(const id of Object.keys(n?.custom||{}))
      if(!known.has(id)){known.add(id);customFields.push({id,name:"历史字段 "+id});}
    const general=[["Zotero 文献编号","论文题目","作者","年份","Zotero 文件夹",
      "阅读状态","阅读优先级","自由笔记","研究问题","理论基础","研究方法",
      "样本与数据","主要结论","作用机制","异质性","研究局限","研究启发",
       "变量测度（旧版字段 A）","变量测度（旧版字段 B）","最后修改",
      "个人标签","识别策略","综述写作素材","下一步行动","笔记模板",
      ...customFields.map(f=>"自定义："+f.name+(f.archived?"（已归档）":""))]];
    const refs=[...allSavedPaperRefs(db)];
    for(const paperRef of refs){
      if(scope.paperRefs && !scope.paperRefs.has(paperRef))continue;
      const p=map.get(paperRef);
      if(scope.projectId){
        const pr=(db.projectPapers?.[scope.projectId]||[]).includes(paperRef)
          || sections.some(s=>s.projectId===scope.projectId &&
            ((db.sectionPapers?.[s.id]||[]).includes(paperRef)));
        if(!pr)continue;
      }
      const n=normalizeNote(db.notes[paperRef]);
      let folder=p?((p.collectionKeys||[]).map(k=>scope.collections?.find(c=>c.key===k)?.name||"").filter(Boolean).join("；")):"";
      general.push([paperRef,p?.title||"[Zotero 原文献已移除]",
       p?.authors||"",p?.year||"",folder,
       n.status,n.priority,n.freeText,n.analysis.question,n.analysis.theory,
       n.analysis.model,n.analysis.sample,n.analysis.findings,n.analysis.mechanism,
       n.analysis.heterogeneity,n.analysis.limitations,n.analysis.inspiration,
       n.analysis.legacyMeasureA||n.analysis.aiMeasure||"",
       n.analysis.legacyMeasureB||n.analysis.innovationMeasure||"",n.updated,
       n.tags,n.analysis.identification,n.analysis.usage,n.analysis.next,
       (db.templates||[]).find(t=>t.id===n.templateId)?.name||"",
       ...customFields.map(f=>safe(n.custom[f.id]))]);
    }
    // v0.7: reader excerpts as their own sheet so nothing from the reader
    // pipeline is lost in flat exports.
    const excerpts=[["Zotero 文献编号","论文题目","摘录原文","我的批注","页码","来源","摘录时间"]];
    for(const paperRef of refs){
      if(scope.paperRefs && !scope.paperRefs.has(paperRef))continue;
      if(scope.projectId && !general.slice(1).some(row=>row[0]===paperRef))continue;
      const n=normalizeNote(db.notes[paperRef]);
      for(const e of n.excerpts||[]){
        const p=map.get(paperRef);
        excerpts.push([paperRef,p?.title||"[Zotero 原文献已移除]",e.text||"",
          e.comment||"",safe(e.page),safe(e.source),safe(e.at).slice(0,19).replace("T"," ")]);
      }
    }
    const sheets=[["章节笔记",perSection],["文献阅读笔记",general]];
    if(excerpts.length>1)sheets.push(["文献摘录",excerpts]);
    return sheets;
  }
  function exportProjectSheets(items,db,scope={}) {
    const sheets=exportSavedNotes(items,db,scope);
    const projects=db.projects.filter(p=>!scope.projectId||p.id===scope.projectId);
    const prIds=new Set(projects.map(p=>p.id));
    const rowSections=db.sections.filter(s=>prIds.has(s.projectId));
    const structure=[["项目","章节路径","章节编号","上级章节编号","章节名称","章节简介","分析字段","关联文献数"]];
    for(const s of rowSections)structure.push([
      projects.find(p=>p.id===s.projectId)?.name||"",sectionPath(db,s.id),
      s.id,s.parentId||"",s.name,s.intro||"",
      (s.fields||[]).map(f=>f.name).join("；"),(db.sectionPapers?.[s.id]||[]).length
    ]);
    const ideas=[["研究想法","研究内容","状态","关联文献","最近修改"],
      ...db.ideas.map(x=>[x.title,x.body,x.stage,(x.linkedKeys||[]).join("；"),x.updated])];
    return [["论文项目与章节",structure],...sheets,["研究想法",ideas]];
  }

  // v0.8 — notes are the single source of truth; matrix views contain only references.
  const NOTE_HISTORY_LIMIT=20;
  function noteContent(n){
    const copy=clone(normalizeNote(n));delete copy.history;delete copy.updated;
    for(const obj of [copy.analysis,copy.custom])for(const k of Object.keys(obj))
      if(obj[k]===""||obj[k]==null)delete obj[k];
    return copy;
  }
  function updateNote(db,key,draft){
    const old=db.notes[key], next=normalizeNote(draft);
    if(old && JSON.stringify(noteContent(old))===JSON.stringify(noteContent(next)))return false;
    if(!old && JSON.stringify(noteContent(next))===JSON.stringify(noteContent(emptyNote())))return false;
    next.history=Array.isArray(old?.history)?clone(old.history):[];
    if(old)next.history.unshift({id:uid(),at:old.updated||formatTime(),note:noteContent(old)});
    next.history=next.history.slice(0,NOTE_HISTORY_LIMIT);
    next.updated=formatTime();db.notes[key]=next;
    return true;
  }
  function restoreNoteVersion(db,key,id){
    const current=db.notes[key], entry=current?.history?.find(h=>h.id===id);
    if(!entry)return false;
    return updateNote(db,key,clone(entry.note));
  }
  function fieldList(db,n={}){
    const template=(db.templates||[]).find(t=>t.id===n.templateId);
    return db.fields.filter(f=>!f.archived &&
      (!f.templateOnly && !template || template?.fieldIds?.includes(f.id) ||
       String(n.custom?.[f.id]??"").trim()));
  }
  function archiveField(db,id){
    const f=db.fields.find(x=>x.id===id);
    if(!f || f.archived)return false;
    f.archived=true;return true;
  }
  function noteSearchText(db,key,p={}){
    const n=normalizeNote(db.notes[key]);
    const parts=[p.title,p.authors,p.year,p.journal,p.doi,p.abstract,
      ...(p.tags||[]),n.status,n.priority,n.tags,n.freeText,n.metadata?.title,
      n.metadata?.authors,...Object.values(n.analysis),...Object.values(n.custom),
      ...(n.excerpts||[]).flatMap(e=>[e.text,e.comment,e.page]),
      ...db.fields.filter(f=>String(n.custom?.[f.id]??"").trim()).map(f=>f.name)];
    for(const [id,sn] of Object.entries(db.sectionNotes||{})){
      if(id.endsWith("|"+key))parts.push(sectionPath(db,id.slice(0,id.indexOf("|"))),
        sn.text,...Object.values(sn.values||{}));
    }
    return parts.map(x=>String(x??"")).join("\n").toLocaleLowerCase();
  }

  // v0.9: matrix views, membership, filtering, range selection and batch transactions.
  const matrixColumnCatalog=db=>[
    {id:"meta:title",name:"题名",readonly:true},
    {id:"meta:year",name:"年份",readonly:true},
    {id:"meta:authors",name:"作者",readonly:true},
    {id:"meta:journal",name:"期刊",readonly:true},
    {id:"meta:doi",name:"DOI",readonly:true},
    {id:"meta:abstract",name:"摘要",readonly:true},
    {id:"meta:tags",name:"Zotero 标签",readonly:true},
    {id:"note:status",name:"阅读状态",type:"select",options:["待读","阅读中","已精读"]},
    {id:"note:priority",name:"阅读优先级",type:"select",options:["普通","重点","必读"]},
    {id:"note:tags",name:"个人标签"},{id:"note:freeText",name:"自由笔记",type:"textarea"},
    ...ANALYSIS_FIELDS.map(([id,name])=>({id:"analysis:"+id,name,type:"textarea"})),
    ...db.fields.filter(f=>!f.archived).map(f=>({...f,id:"custom:"+f.id}))
  ];
  function matrixFields(db){return matrixColumnCatalog(db);}
  function matrixValue(db,key,id,p={}){
    const n=db.notes[key]||{},[kind,field]=id.split(":");
    const value=kind==="meta"?(p[field]??n.metadata?.[field]):
      kind==="note"?n[field]:kind==="analysis"?n.analysis?.[field]:kind==="custom"?n.custom?.[field]:"";
    return Array.isArray(value)?value.join("；"):safe(value);
  }
  function matrixMembership(db,items,m,collections=[]){
    const scope=m.scope||{mode:"manual"},mode=scope.mode||"manual",id=scope.id;
    if(["folder","project","section"].includes(mode)&&!id)return [];
    let keys=[];
    if(mode==="all")keys=items.map(ref);
    else if(mode==="saved")keys=[...allSavedPaperRefs(db)];
    else if(mode==="folder"){
      const ids=scope.children!==false?descendantsOf(collections,id):new Set([String(id)]);
      keys=items.filter(p=>(p.collectionKeys||[]).some(x=>ids.has(x))).map(ref);
    }else if(mode==="project"){
      const sections=db.sections.filter(s=>s.projectId===id);
      keys=[...(db.projectPapers[id]||[]),...sections.flatMap(s=>db.sectionPapers[s.id]||[]),
        ...Object.keys(db.sectionNotes).filter(k=>sections.some(s=>k.startsWith(s.id+"|"))).map(k=>k.slice(k.indexOf("|")+1)),
        ...Object.keys(db.notes).filter(k=>(db.notes[k]?.projectIds||[]).includes(id))];
    }else if(mode==="section"){
      keys=[...(db.sectionPapers[id]||[]),...Object.keys(db.sectionNotes).filter(k=>k.startsWith(id+"|")).map(k=>k.slice(id.length+1))];
    }else keys=m.paperRefs||[];
    return [...new Set(keys)];
  }
  function matrixMatches(value,rule){
    const v=safe(value).trim(),q=safe(rule.value).trim(),a=v.toLocaleLowerCase(),b=q.toLocaleLowerCase();
    switch(rule.op){
      case "contains":return a.includes(b);
      case "not-contains":return !a.includes(b);
      case "eq":return a===b;
      case "ne":return a!==b;
      case "empty":return !v;
      case "filled":return !!v;
      case "gte":return !!v&&!!q&&Number.isFinite(Number(v))&&Number.isFinite(Number(q))&&Number(v)>=Number(q);
      case "lte":return !!v&&!!q&&Number.isFinite(Number(v))&&Number.isFinite(Number(q))&&Number(v)<=Number(q);
      default:return false;
    }
  }
  function matrixRows(db,items,m,query="",sort="",collections=[]){
    const byRef=papersByRef(items),catalog=matrixFields(db),known=new Set(catalog.map(f=>f.id));
    const byField=new Map(catalog.map(f=>[f.id,f]));
    const fields=[...new Set(m.fieldIds||[])].map(id=>byField.get(id)).filter(Boolean);
    const keys=matrixMembership(db,items,m,collections);
    const rules=Array.isArray(m.filters)?m.filters:[];
    // Archived or deleted fields must not silently broaden a saved filter.
    const invalidRules=rules.filter(r=>!r||!known.has(r.field)||!["contains","not-contains","eq","ne","empty","filled","gte","lte"].includes(r.op));
    const rows=[];
    for(const key of keys){
      const p=byRef.get(key)||{},meta=db.notes[key]?.metadata||{};
      const title=p.title||meta.title||"[Zotero 条目已移除] "+key;
      const value=id=>matrixValue(db,key,id,p);
      if(invalidRules.length)continue;
      if(rules.length){
        const matches=rules.map(r=>matrixMatches(value(r.field),r));
        if(m.filterJoin==="or"?!matches.some(Boolean):!matches.every(Boolean))continue;
      }
      const values=fields.map(f=>value(f.id)),year=p.year||meta.year||"";
      if(query&&!([title,year,p.authors||meta.authors,key,...values].join("\n").toLocaleLowerCase().includes(query.toLocaleLowerCase())))continue;
      rows.push({key,title,year,values,sortValue:sort.includes("|")?value(sort.split("|")[1]):""});
    }
    if(sort==="year-desc")rows.sort((a,b)=>String(b.year).localeCompare(String(a.year)));
    if(sort==="year-asc")rows.sort((a,b)=>String(a.year).localeCompare(String(b.year)));
    if(sort==="title")rows.sort((a,b)=>a.title.localeCompare(b.title));
    if(sort.startsWith("asc|")||sort.startsWith("desc|")){
      const f=catalog.find(f=>f.id===sort.split("|")[1]),factor=sort.startsWith("desc")?-1:1;
      rows.sort((a,b)=>{
        const x=a.sortValue.trim(),y=b.sortValue.trim();
        if(!x||!y)return !x&&!y?0:!x?1:-1;
        const num=(f?.type==="number"||f?.id==="meta:year")&&Number.isFinite(Number(x))&&Number.isFinite(Number(y));
        return factor*(num?Number(x)-Number(y):x.localeCompare(y,undefined,{numeric:true,sensitivity:"base"}));
      });
    }
    return {fields,rows,total:keys.length,invalidRules};
  }
  function matrixStats(result){
    const fields=result.fields.map((f,i)=>{
      const filled=result.rows.filter(r=>safe(r.values[i]).trim()).length;
      return {id:f.id,name:f.name,filled,total:result.rows.length,readonly:!!f.readonly};
    });
    const editable=fields.filter(f=>!f.readonly);
    const total=editable.reduce((n,f)=>n+f.total,0),filled=editable.reduce((n,f)=>n+f.filled,0);
    return {fields,filled,total,percent:total?Math.round(100*filled/total):0};
  }
  function matrixExport(db,items,m,query="",sort="",transpose=false,collections=[]){
    const {fields,rows}=matrixRows(db,items,m,query,sort,collections);
    if(transpose)return [["分析字段",...rows.map(r=>r.title+" ["+r.key+"]")],
      ...fields.map((f,i)=>[f.name,...rows.map(r=>r.values[i])])];
    return [["文献","Zotero 文献编号",...fields.map(f=>f.name)],
      ...rows.map(r=>[r.title,r.key,...r.values])];
  }
  function validateMatrixValue(f,value,previous){
    const val=safe(value);
    if(f.type==="number"&&val&&!Number.isFinite(Number(val)))throw Error(f.name+"：请输入有效数字");
    if(f.type==="date"&&val&&val!==previous){
      const dt=new Date(val+"T00:00:00Z");
      if(!/^\d{4}-\d{2}-\d{2}$/.test(val)||!Number.isFinite(dt.getTime())||dt.toISOString().slice(0,10)!==val)
        throw Error(f.name+"：日期格式应为 YYYY-MM-DD，且日期有效");
    }
    if(f.type==="select"&&val&&!(f.options||[]).includes(val)&&val!==previous)
      throw Error(f.name+"：请选择已配置的选项");
    return val;
  }
  function matrixBatch(db,items,changes,{historical=false}={}){
    const byRef=papersByRef(items),fields=new Map(matrixFields(db).map(f=>[f.id,f]));
    const drafts=new Map(),tx=[],seen=new Set();
    if(changes.length>10000)throw Error("一次最多修改 10000 个单元格");
    for(const c of changes){
      const f=fields.get(c.field),key=c.key,token=JSON.stringify([key,c.field]);
      if(!f||f.readonly)throw Error("字段不可编辑（已归档、删除或只读）："+c.field);
      if(!key||seen.has(token))throw Error("批量操作含无效或重复单元格");
      seen.add(token);
      const old=matrixValue(db,key,c.field,byRef.get(key)||{});
      if(c.expected!==undefined&&safe(c.expected)!==old)
        throw Error("内容已被其他操作修改；为保护笔记，已取消整批操作。");
      // Undo/redo may restore a value that predates a select option change.
      const val=historical?safe(c.value):validateMatrixValue(f,c.value,old);
      if(old===val)continue;
      let n=drafts.get(key);
      if(!n){
        n=normalizeNote(db.notes[key]);const p=byRef.get(key);
        if(p)n.metadata={title:p.title||"",authors:p.authors||"",year:p.year||"",journal:p.journal||"",doi:p.doi||""};
        drafts.set(key,n);
      }
      const [kind,id]=c.field.split(":");
      if(kind==="note")n[id]=val;
      else if(kind==="analysis")n.analysis[id]=val;
      else if(kind==="custom")n.custom[id]=val;
      tx.push({key,field:c.field,before:old,after:val});
    }
    // Validate every target before mutating data. One history snapshot per paper per batch.
    for(const [key,n] of drafts)updateNote(db,key,n);
    return tx;
  }
  function setMatrixValue(db,key,id,value,p){
    return matrixBatch(db,p?[p]:[],[{key,field:id,value}]).length>0;
  }
  function replayMatrixBatch(db,items,transaction,undo=true){
    if(transaction.some(c=>!db.notes[c.key]))throw Error("相关笔记已被删除；为保护数据，已取消撤销或重做。");
    return matrixBatch(db,items,transaction.map(c=>({key:c.key,field:c.field,
      expected:undo?c.after:c.before,value:undo?c.before:c.after})),{historical:true});
  }
  function matrixGrid(result,transpose=false){
    const rows=result.rows,fields=result.fields;
    return transpose?fields.map((f,i)=>rows.map(r=>({key:r.key,field:f.id,value:r.values[i],readonly:!!f.readonly}))):
      rows.map(r=>fields.map((f,i)=>({key:r.key,field:f.id,value:r.values[i],readonly:!!f.readonly})));
  }
  function matrixRange(grid,anchor,end=anchor){
    if(!anchor||!end||!grid.length||!grid[0].length)return [];
    const r0=Math.min(anchor.r,end.r),r1=Math.max(anchor.r,end.r);
    const c0=Math.min(anchor.c,end.c),c1=Math.max(anchor.c,end.c);
    if(r0<0||c0<0||r1>=grid.length||c1>=grid[0].length)return [];
    return grid.slice(r0,r1+1).map(row=>row.slice(c0,c1+1));
  }
  function matrixTSV(rows){
    return rows.map(row=>row.map(value=>{
      const s=safe(value);
      return /[\t\r\n"]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
    }).join("\t")).join("\r\n");
  }
  function parseMatrixTSV(text){
    if(!text)return [[""]];
    const result=[];let row=[],cell="",quoted=false,closed=false;
    const src=String(text);
    const push=()=>{row.push(cell);cell="";closed=false;};
    const end=()=>{push();result.push(row);row=[];};
    for(let i=0;i<src.length;i++){
      const ch=src[i];
      if(quoted){
        if(ch==='"'){
          if(src[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}
        }else cell+=ch;
      }else if(ch==='"'&&!cell&&!closed){quoted=true;}
      else if(ch==="\t"){push();}
      else if(ch==="\r"||ch==="\n"){if(ch==="\r"&&src[i+1]==="\n")i++;end();}
      else if(closed)throw Error("粘贴文本中的引号格式有误");
      else cell+=ch;
    }
    if(quoted)throw Error("粘贴文本中的引号未闭合");
    if(row.length||cell||closed||!result.length||!/[\r\n]$/.test(src))end();
    return result;
  }
  function matrixPastePlan(grid,anchor,end,values){
    if(!anchor||!values.length||!values[0].length)throw Error("请先选择起始单元格");
    const width=values[0].length;
    if(values.some(r=>r.length!==width))throw Error("粘贴内容的每行列数必须一致");
    const r0=Math.min(anchor.r,end?.r??anchor.r),c0=Math.min(anchor.c,end?.c??anchor.c);
    const range=matrixRange(grid,anchor,end||anchor);
    if(!range.length)throw Error("当前选择已失效");
    const multiple=range.length>1||range[0].length>1;
    if(multiple&&(range.length!==values.length||range[0].length!==width))
      throw Error("粘贴范围与选中区域的行列数不一致");
    const target=matrixRange(grid,{r:r0,c:c0},{r:r0+values.length-1,c:c0+width-1});
    if(!target.length)throw Error("粘贴内容超出当前页的矩阵范围");
    return target.flatMap((row,i)=>row.map((c,j)=>{
      if(c.readonly)throw Error("粘贴区域包含只读题录字段，请重新选择");
      return {key:c.key,field:c.field,expected:c.value,value:values[i][j]};
    }));
  }


  // ── 优化 2：搜索索引 ────────────────────────────────────────────────────────
  // 以往每次按键都对所有笔记重新调用 noteSearchText()（字符串拼接 + includes），
  // 文献量增大时会明显变慢。
  // 新方案：加载完成后一次性建立倒排索引，笔记变更时增量更新，查询时走索引。
  //
  // 分词策略：
  //   · 拉丁字母 / 数字：以非字母数字字符为分隔符，取 ≥2 字符的词。
  //   · CJK 字符：单字 + 相邻双字 bigram，覆盖绝大多数中文词组。
  // 查询时对查询串做相同分词，然后取各词的索引结果交集，
  // 并对每个索引 token 做 includes 子串匹配，支持前缀和子串搜索。
  let _searchIndex = null;  // Map<string, Set<string>>  token → paper ref 集合
  let _keyTexts   = null;   // Map<string, string>       key   → 已计算的全文搜索串

  function _tokenize(text) {
    const tokens = new Set();
    const src = String(text || "").toLocaleLowerCase();
    // 拉丁 / 数字词
    for (const t of (src.match(/[a-z0-9À-ɏ]{2,}/g) || []))
      tokens.add(t);
    // CJK 单字 + bigram
    const cjk = src.match(/[一-鿿぀-ヿ가-힯]/g) || [];
    for (let i = 0; i < cjk.length; i++) {
      tokens.add(cjk[i]);
      if (i + 1 < cjk.length) tokens.add(cjk[i] + cjk[i + 1]);
    }
    return tokens;
  }

  function buildIndex(db, items) {
    _searchIndex = new Map();
    _keyTexts    = new Map();
    const byRef = new Map((items || []).map(p => [ref(p), p]));
    for (const key of Object.keys(db.notes)) {
      const text = noteSearchText(db, key, byRef.get(key) || {});
      _keyTexts.set(key, text);
      for (const t of _tokenize(text)) {
        if (!_searchIndex.has(t)) _searchIndex.set(t, new Set());
        _searchIndex.get(t).add(key);
      }
    }
  }

  function updateIndexForKey(db, key, p) {
    if (!_searchIndex || !_keyTexts) return; // 索引尚未建立，跳过
    const old = _keyTexts.get(key);
    if (old !== undefined) {
      // 先从索引中删除该 key 的旧条目
      for (const t of _tokenize(old)) _searchIndex.get(t)?.delete(key);
    }
    if (db.notes[key]) {
      const text = noteSearchText(db, key, p || {});
      _keyTexts.set(key, text);
      for (const t of _tokenize(text)) {
        if (!_searchIndex.has(t)) _searchIndex.set(t, new Set());
        _searchIndex.get(t).add(key);
      }
    } else {
      _keyTexts.delete(key);
    }
  }

  // 返回匹配 query 的 paper ref Set，索引未就绪时返回 null（调用方回退到全文扫描）。
  function searchIndex(query) {
    if (!_searchIndex || !_searchIndex.size || !query) return null;
    const qTokens = [..._tokenize(query)];
    if (!qTokens.length) return null;
    let result = null;
    for (const qt of qTokens) {
      const bucket = new Set();
      for (const [token, keys] of _searchIndex) {
        if (token.includes(qt)) for (const k of keys) bucket.add(k);
      }
      result = result === null ? bucket
             : new Set([...result].filter(k => bucket.has(k)));
      if (result.size === 0) break; // 提前退出：交集已为空
    }
    return result ?? new Set();
  }

  return {uid,clone,ref,emptyDB,emptyNote,newIdea,normalizeNote,applyExcerpt,validateDB,
    updateNote,restoreNoteVersion,fieldList,archiveField,noteSearchText,matrixFields,matrixValue,setMatrixValue,matrixRows,matrixExport,
    matrixMembership,matrixMatches,matrixStats,matrixBatch,replayMatrixBatch,matrixGrid,matrixRange,matrixTSV,parseMatrixTSV,matrixPastePlan,
    getZotero,storagePath,historyPath,load,save,backupCurrent,DATA_VERSION,packMatrixHistory,
    readZoteroItems,
    activateItem,openPDF,sheetRows,exportSheets,csv,parseCSV,mapImport,
    descendantsOf,sectionNote,sectionNoteID,sectionPath,
    sectionLinkGroups,stageSectionLinks,stageSectionUnlink,stageRestoreSectionLink,
    exportSavedNotes,exportProjectSheets,allSavedPaperRefs,
    buildIndex,updateIndexForKey,searchIndex,
    ANALYSIS_FIELDS,OLD_HEADERS,UNIVERSAL_HEADERS,names,formatTime};
})();
