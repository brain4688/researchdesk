/* Minimal OOXML workbook writer/reader.
 * Self-contained: no network/CDN dependency. Writing uses STORE ZIP entries.
 * For import, ZIP unpacking is delegated to the main process (JSZip).
 */
var RDXLSX=(()=>{
  "use strict";
  const enc=new TextEncoder(),dec=new TextDecoder("utf-8");
  const escapeXML = s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;")
    .replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
  function cellCol(i){let s="";for(let n=i+1;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;}
  const styles=`<?xml version="1.0" encoding="UTF-8"?>
  <styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
   <fonts count="2"><font><sz val="11"/><name val="Arial"/></font>
     <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts>
   <fills count="3"><fill><patternFill patternType="none"/></fill>
     <fill><patternFill patternType="gray125"/></fill>
     <fill><patternFill patternType="solid"><fgColor rgb="FF5467BF"/><bgColor indexed="64"/></patternFill></fill></fills>
   <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
   <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
   <cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
   <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/>
   <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
   <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs>
   <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
  </styleSheet>`;
  function worksheetXML(rows,profile={}){
    const matrix=!!profile?.matrix;
    let maxC=rows.reduce((n,row)=>Math.max(n,row.length),1),last=cellCol(maxC-1)+Math.max(1,rows.length);
    if(matrix&&(maxC>16384||rows.length>1048576))throw Error("矩阵超出 Excel 工作表行列上限；请缩小范围或导出 CSV。");
    const widths=Array.from({length:maxC},(_,i)=>{
      const n=Number(profile?.widths?.[i]);
      return matrix&&Number.isFinite(n)&&n>0?Math.max(12,Math.min(125,Math.round(n/7))):i===1?37:i===0?21:24;
    });
    const cols=widths.map((width,i)=>`<col min="${i+1}" max="${i+1}" width="${width}" customWidth="1"/>`).join("");
    const body=rows.map((row,i)=>{
      const cells=row.map((v,j)=>{
        const str=String(v??"");
        if(matrix&&(str.length>32767||/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(str)))
          throw Error("第 "+(i+1)+" 行、第 "+(j+1)+" 列内容超出 Excel 单元格限制或含非法控制字符；可导出 CSV/Markdown 保留原文。");
        const addr=cellCol(j)+String(i+1),style=matrix?(i===0?3:2):i===0?1:0;
        if(matrix&&typeof v==="number"&&Number.isFinite(v))return `<c r="${addr}" s="${style}"><v>${v}</v></c>`;
        return `<c r="${addr}" t="inlineStr"${style?` s="${style}"`:""}><is><t xml:space="preserve">${escapeXML(str)}</t></is></c>`;
      }).join("");
      let height=i===0?28:0;
      if(matrix){
        const lines=row.reduce((n,value,j)=>{
          const str=String(value??""),w=Math.max(5,widths[j]-3);
          return Math.max(n,str.split(/\r?\n/).reduce((k,line)=>k+Math.max(1,Math.ceil([...line].reduce((a,c)=>a+(c.charCodeAt(0)>255?2:1),0)/w)),0));
        },1);
        height=Math.min(409,Math.max(i===0?28:22,lines*15+8));
      }
      return `<row r="${i+1}"${height?` ht="${height}" customHeight="1"`:""}>${cells}</row>`;
    }).join("");
    const freeze=matrix?Math.min(maxC-1,Math.max(0,Number(profile?.freezeColumns??1)||0)):0;
    const pane=freeze?`<pane xSplit="${freeze}" ySplit="1" topLeftCell="${cellCol(freeze)}2" activePane="bottomRight" state="frozen"/>`:
      '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
      <dimension ref="A1:${last}"/>
      <sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews>
      <cols>${cols}</cols><sheetData>${body}</sheetData><autoFilter ref="A1:${last}"/></worksheet>`;
  }
  let crcTable=null;
  function crc32(b) {
    if(!crcTable)crcTable=Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);return c>>>0;});
    let crc=0xFFFFFFFF;for(let i=0;i<b.length;i++)crc=crcTable[(crc^b[i])&255]^(crc>>>8);
    return (crc^0xFFFFFFFF)>>>0;
  }
  const wr16=(a,o,n)=>{a[o]=n&255;a[o+1]=(n>>8)&255;};
  const wr32=(a,o,n)=>{wr16(a,o,n&65535);wr16(a,o+2,n>>>16);};
  function zipFiles(files){
    const locals=[],central=[];let offset=0;
    for(const [name,text] of files){
      const fn=enc.encode(name),data=enc.encode(text),crc=crc32(data);
      const local=new Uint8Array(30+fn.length+data.length);
      wr32(local,0,0x04034b50);wr16(local,4,20);wr16(local,6,0x0800);
      wr16(local,8,0);wr16(local,10,0);wr16(local,12,0);
      wr32(local,14,crc);wr32(local,18,data.length);wr32(local,22,data.length);
      wr16(local,26,fn.length);wr16(local,28,0);
      local.set(fn,30);local.set(data,30+fn.length);
      locals.push(local);
      const c=new Uint8Array(46+fn.length);
      wr32(c,0,0x02014b50);wr16(c,4,20);wr16(c,6,20);
      wr16(c,8,0x0800);wr16(c,10,0);wr16(c,12,0);wr16(c,14,0);
      wr32(c,16,crc);wr32(c,20,data.length);wr32(c,24,data.length);
      wr16(c,28,fn.length);wr16(c,30,0);wr16(c,32,0);
      wr16(c,34,0);wr16(c,36,0);wr32(c,38,0);wr32(c,42,offset);
      c.set(fn,46);central.push(c);
      offset+=local.length;
    }
    const centralSize=central.reduce((n,b)=>n+b.length,0);
    const output=new Uint8Array(offset+centralSize+22);
    let cursor=0;
    for(const arr of locals){output.set(arr,cursor);cursor+=arr.length;}
    for(const arr of central){output.set(arr,cursor);cursor+=arr.length;}
    wr32(output,cursor,0x06054b50);
    wr16(output,cursor+4,0);wr16(output,cursor+6,0);
    wr16(output,cursor+8,files.length);wr16(output,cursor+10,files.length);
    wr32(output,cursor+12,centralSize);wr32(output,cursor+16,offset);
    wr16(output,cursor+20,0);
    return output;
  }
  function exportWorkbook(sheets){
    if(!sheets||!sheets.length)throw new Error("没有可导出的工作表");
    const fileList=[
      ["[Content_Types].xml",`<?xml version="1.0" encoding="UTF-8"?>
       <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
       <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
       <Default Extension="xml" ContentType="application/xml"/>
       <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
       <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
       ${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}
       </Types>`],
      ["_rels/.rels",`<?xml version="1.0" encoding="UTF-8"?>
       <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
       <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
       </Relationships>`],
      ["xl/workbook.xml",`<?xml version="1.0" encoding="UTF-8"?>
       <workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
        xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <bookViews><workbookView/></bookViews><sheets>${sheets.map(([name],i)=>`<sheet name="${escapeXML(name).slice(0,31)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join("")}</sheets>
       </workbook>`],
      ["xl/_rels/workbook.xml.rels",`<?xml version="1.0" encoding="UTF-8"?>
       <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
       ${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join("")}
       <Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
       </Relationships>`],
      ["xl/styles.xml",styles],
      ...sheets.map(([_,rows,profile],i)=>[`xl/worksheets/sheet${i+1}.xml`,worksheetXML(rows,profile)])
    ];
    return zipFiles(fileList);
  }
  function parseSheet(xml,shared){
    const doc=new DOMParser().parseFromString(xml,"application/xml");
    if(doc.querySelector("parsererror"))throw new Error("Excel XML 格式无效");
    const rows=[];
    for(const r of doc.getElementsByTagName("row")){
      const line=[];
      for(const c of r.getElementsByTagName("c")){
        const pos=c.getAttribute("r")||"A1";const letters=pos.match(/^[A-Z]+/)?.[0]||"A";
        let col=0;for(const ch of letters)col=col*26+(ch.charCodeAt(0)-64);
        let value="";
        const typ=c.getAttribute("t");
        if(typ==="inlineStr")value=c.getElementsByTagName("is")[0]?.textContent||"";
        else {
          value=c.getElementsByTagName("v")[0]?.textContent||"";
          if(typ==="s")value=shared[Number(value)]||"";
        }
        line[col-1]=value;
      }
      rows.push(Array.from({length:line.length},(_,i)=>line[i]||""));
    }
    return rows;
  }
  /* 独立版：ZIP 解包交由主进程 JSZip 完成，渲染层只负责 XML 解析。
     调用方需 await 本函数。 */
  async function importWorkbook(path){
    const names=["xl/sharedStrings.xml"];
    for(let i=1;i<=50;i++)names.push(`xl/worksheets/sheet${i}.xml`);
    const texts=await RDApp.zipReadTexts(path,names);

    let shared=[];
    const sxml=texts["xl/sharedStrings.xml"];
    if(sxml){
      const doc=new DOMParser().parseFromString(sxml,"application/xml");
      shared=[...doc.getElementsByTagName("si")].map(si=>
        [...si.getElementsByTagName("t")].map(t=>t.textContent).join(""));
    }
    const sheets=[];
    for(let i=1;i<=50;i++){
      const xml=texts[`xl/worksheets/sheet${i}.xml`];
      if(!xml)continue;
      sheets.push(parseSheet(xml,shared));
    }
    if(!sheets.length)throw new Error("没有发现 Excel 工作表");
    // Accept a sheet with a Zotero key, DOI, or title header.
    const good=sheets.find(rows=>(rows||[]).slice(0,10).some(row=>
      row.some(v=>["论文题目","文献题名","DOI","Zotero Item Key","文献标题","标题"].includes(String(v).trim()))));
    if(!good)throw new Error("没有发现可识别的文献表头");
    // Some old templates have titles after introductory rows.
    const pos=good.findIndex(row=>row.some(v=>["论文题目","文献题名","DOI","Zotero Item Key","文献标题","标题"].includes(String(v).trim())));
    return good.slice(pos);
  }
  return {exportWorkbook,importWorkbook,zipFiles,worksheetXML};
})();
