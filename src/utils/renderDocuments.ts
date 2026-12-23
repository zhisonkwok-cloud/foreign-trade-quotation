import {documentColors} from './appearance';
import type { TradeDocument } from './documentModel';
import { documentRows, splitText } from './documentModel';
import { documentFieldGroups, documentMeta, hasCompactClosingSections, spreadsheetPageBreaks, type PrintRowGroup } from './documentLayout';
import type { QuoteLineImage } from '../types';
import { readDesktopImageDataUrl } from './desktopMedia';
import { money } from './calculations';

export interface RenderImage {dataUrl:string;width:number;height:number}
const images=new Map<string,Promise<RenderImage>>();
export async function documentImage(ref:QuoteLineImage):Promise<RenderImage> {
  const key=ref.mediaId ?? ref.dataUrl ?? '';
  let cached=images.get(key);if(cached)return cached;
  cached=(async()=>{
    const url=await readDesktopImageDataUrl(ref);
    if(!url)throw new Error(`缺少图片「${ref.fileName}」，请恢复图片后再导出。`);
    const image=await new Promise<HTMLImageElement>((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(new Error(`图片无法读取：${ref.fileName}`));i.src=url;});
    if(!image.naturalWidth||!image.naturalHeight)throw new Error('图片尺寸无效。');
    if(!url.startsWith('data:image/webp'))return {dataUrl:url,width:image.naturalWidth,height:image.naturalHeight};
    const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;
    const ctx=c.getContext('2d');if(!ctx)throw new Error('无法转换图片');ctx.drawImage(image,0,0);
    return {dataUrl:c.toDataURL('image/png'),width:c.width,height:c.height};
  })();images.set(key,cached);try{return await cached;}catch(e){images.delete(key);throw e;}
}
export const fitImage=(i:RenderImage,w:number,h:number)=>{const s=Math.min(w/i.width,h/i.height);return {width:i.width*s,height:i.height*s};};
const logoRef=(d:TradeDocument):QuoteLineImage|undefined=>d.profile.logoDataUrl||d.profile.logoMediaId?{dataUrl:d.profile.logoDataUrl,mediaId:d.profile.logoMediaId,mimeType:d.profile.logoMimeType || 'image/png',fileName:d.profile.logoFileName || 'Logo'}:undefined;
export const exportNumber=(v:string|number,index:number,d:TradeDocument)=>typeof v==='number'&&d.kind!=='packing'&&index>=2?v.toFixed(2):String(v);
const {ink:INK,muted:MUTED}=documentColors();
let pdfInit:Promise<any>|undefined;
async function pdfEngine() {
  if(!pdfInit)pdfInit=(async()=>{
    const module=await import('pdfmake/build/pdfmake');
    const pdf:any=module.default;
    const files=await Promise.all(['NotoSansSC-Regular.otf','NotoSansArabic-Regular.ttf'].map(async name=>{
      const r=await fetch(`/fonts/${name}`);if(!r.ok)throw new Error('离线字体加载失败');
      const bytes=new Uint8Array(await r.arrayBuffer());let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));return [name,btoa(s)];
    }));
    const bundledLatin=await import('pdfmake/build/vfs_fonts');
    pdf.addVirtualFileSystem({...bundledLatin.default,...Object.fromEntries(files)});
    pdf.addFonts({Roboto:{normal:'Roboto-Regular.ttf',bold:'Roboto-Medium.ttf',italics:'Roboto-Italic.ttf',bolditalics:'Roboto-MediumItalic.ttf'},Noto:{normal:'NotoSansSC-Regular.otf',bold:'NotoSansSC-Regular.otf',italics:'NotoSansSC-Regular.otf',bolditalics:'NotoSansSC-Regular.otf'},Arabic:{normal:'NotoSansArabic-Regular.ttf',bold:'NotoSansArabic-Regular.ttf',italics:'NotoSansArabic-Regular.ttf',bolditalics:'NotoSansArabic-Regular.ttf'}});
    return pdf;
  })().catch(e=>{pdfInit=undefined;throw e;});return pdfInit;
}
function runs(text:string) {
  const cjk=/[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/;
  const arabic=/[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\uFB50-\uFDFF\uFE70-\uFEFF]/;
  return text.split(/([\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\uFB50-\uFDFF\uFE70-\uFEFF]+|[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]+)/g)
    .filter(Boolean).map(part=>({text:part,font:arabic.test(part)?'Arabic':cjk.test(part)?'Noto':'Roboto'}));
}
function pdfText(text:string,extra:Record<string,unknown>={}) {return {text:runs(text || ' '),...extra};}
const noRules={hLineWidth:()=>0,vLineWidth:()=>0,paddingLeft:()=>0,paddingRight:()=>0,paddingTop:()=>0,paddingBottom:()=>0};
function pdfFields(fields:[string,string][],labelWidth=58) {
  const body=fields.filter(([,value])=>Boolean(value)).flatMap(([label,value])=>
    splitText(value,400).map((part,index)=>[
      pdfText(label+(index?' (cont.)':''),{color:MUTED,fontSize:8.3,margin:[0,1,8,4]}),
      pdfText(part,{fontSize:9.5,color:INK,margin:[0,0,0,4]}),
    ]));
  return body.length?{table:{widths:[labelWidth,'*'],body,dontBreakRows:true},layout:noRules}:pdfText('');
}
function pdfParty(title:string,fields:[string,string][],GREEN:string) {
  const company=fields.find(([label,value])=>label==='Buyer'&&value);
  return {width:'*',stack:[
    pdfText(title,{fontSize:8.5,bold:true,color:GREEN,characterSpacing:.7,margin:[0,0,0,8]}),
    ...(company?[pdfText(company[1],{fontSize:11,bold:true,margin:[0,0,0,7]})]:[]),
    pdfFields(fields.filter(pair=>pair!==company)),
  ]};
}
export async function renderPdf(d:TradeDocument):Promise<Blob> {
  const {accent:GREEN,pale:PALE,line:LINE,headFill:HEAD,headText:HEADTEXT}=documentColors(d.appearance);
  const pdf=await pdfEngine(), rows=documentRows(d),groups=documentFieldGroups(d);
  const body:any[]=[d.headers.map((header,index)=>pdfText(header,{color:HEADTEXT,fillColor:HEAD,bold:true,fontSize:8.5,alignment:index>2?'right':'left',margin:[0,4,0,4]}))];
  for(const row of rows) {
    const firstBreak=row.text.indexOf('\n');
    const description=!row.continuation&&firstBreak>0
      ? {text:[...runs(row.text.slice(0,firstBreak)).map(run=>({...run,bold:true})),...runs(row.text.slice(firstBreak))],margin:[0,1,0,3]}
      : pdfText(row.text,{bold:!row.continuation,margin:[0,1,0,3]});
    const cells:any[]=[pdfText(row.number,{color:MUTED,fontSize:8.5}),description];
    if(d.kind!=='packing') {
      const imgs=await Promise.all(row.images.map(documentImage));
      cells.push(imgs.length?{stack:imgs.map(i=>({image:i.dataUrl,...fitImage(i,78,90),margin:[0,2,0,6]}))}:pdfText(''));
    }
    cells.push(...row.values.map((v,i)=>pdfText(exportNumber(v,i,d),{alignment:i===1&&d.kind!=='packing'?'center':'right'})));
    body.push(cells);
  }
  if(body.length===1)body.push([pdfText('No product lines'),...d.headers.slice(1).map(()=>pdfText(''))]);
  const widths=d.kind==='packing'?[22,'*',50,42,48,48,45]:[22,'*',82,38,40,48,52];
  const logo=logoRef(d),logoImage=logo?await documentImage(logo):undefined;
  const totalRows=d.totals.map(([label,value],index)=>{
    const last=index===d.totals.length-1;
    const style={color:last?HEADTEXT:INK,fillColor:last?HEAD:undefined,fontSize:last?11:9.5,bold:last,margin:[8,5,8,5]};
    return [pdfText(label,style),pdfText(d.kind==='packing'?String(value):typeof value==='number'?money(value,d.currency):value,{...style,alignment:'right'})];
  });
  const content:any[]=[
    {columns:[{width:'*',stack:[pdfText(d.profile.companyName,{fontSize:12.5,bold:true,color:INK,margin:[0,2,0,0]})]},...(logoImage?[{width:72,stack:[{image:logoImage.dataUrl,...fitImage(logoImage,72,38),alignment:'right'}]}]:[])],columnGap:24,margin:[0,0,0,14]},
    pdfText(d.title,{fontSize:22,bold:true,color:INK,margin:[0,0,0,14]}),
    {table:{widths:['*',130,76],body:[documentMeta(d).map(([label,value])=>({fillColor:PALE,stack:[pdfText(label,{fontSize:7.5,color:MUTED,characterSpacing:.45,margin:[0,0,0,4]}),pdfText(value,{fontSize:10,bold:true})]}))]},layout:{...noRules,paddingLeft:()=>10,paddingRight:()=>10,paddingTop:()=>9,paddingBottom:()=>10},margin:[0,0,0,18]},
    {columns:[pdfParty('SELLER',groups.seller,GREEN),pdfParty('BUYER',groups.buyer,GREEN)],columnGap:26,margin:[0,0,0,12]},
    ...(groups.details.some(([,value])=>value)?[pdfText('ORDER & SHIPPING INFORMATION',{fontSize:9,bold:true,color:GREEN,margin:[0,5,0,8]}),pdfFields(groups.details,115)]:[]),
    {margin:[0,8,0,14],table:{headerRows:1,widths,body,dontBreakRows:true},layout:{hLineWidth:(index:number)=>index===0?0:.5,vLineWidth:()=>0,hLineColor:(index:number)=>index===1?GREEN:LINE,paddingLeft:()=>5,paddingRight:()=>5,paddingTop:()=>6,paddingBottom:()=>6}},
    {unbreakable:true,columns:[{width:'*',text:''},{width:280,table:{widths:['*',115],body:totalRows},layout:noRules}]},
    ...(hasCompactClosingSections(d)?[{unbreakable:true,columns:d.sections.map(section=>({width:'*',stack:[pdfText(section.title,{color:GREEN,bold:true,fontSize:9,margin:[0,18,0,8]}),pdfFields(section.fields,70)]})),columnGap:26}]:d.sections.filter(section=>section.fields.some(([,value])=>value)).map(section=>({
      unbreakable:section.title==='BANK DETAILS'&&section.fields.reduce((n,[label,value])=>n+label.length+value.length,0)<600,
      stack:[pdfText(section.title,{color:GREEN,bold:true,fontSize:9,characterSpacing:.3,margin:[0,18,0,8]}),pdfFields(section.fields,115)],
    }))),
    pdfText('Authorized signature: ____________________',{fontSize:9,color:MUTED,margin:[0,24,0,0]}),
  ];
  const def:any={pageSize:'A4',pageMargins:[36,46,36,44],defaultStyle:{font:'Roboto',fontSize:9.5,lineHeight:1.12,color:INK},content,
    info:{title:`${d.title} ${d.number}`,author:d.profile.companyName},
    header:(page:number)=>page===1?{text:''}:{margin:[36,20,36,0],columns:[pdfText(d.title,{fontSize:8,bold:true,color:GREEN}),pdfText(d.number,{alignment:'right',fontSize:8,color:MUTED})]},
    footer:(page:number,count:number)=>({margin:[36,13,36,0],columns:[pdfText(`${d.number}  |  ${d.date}  |  ${d.currency}`,{fontSize:7.5,color:MUTED}),pdfText(`${page} / ${count}`,{fontSize:8,alignment:'right',color:MUTED})]}),
  };
  return new Promise<Blob>((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('文档排版超时，请检查图片和超长字段后重试。')),90000);try{pdf.createPdf(def).getBlob((blob:Blob)=>{clearTimeout(timer);resolve(blob);});}catch(e){clearTimeout(timer);reject(e);}});
}

export async function renderWord(d:TradeDocument):Promise<Blob> {
  const {accent:GREEN,pale:PALE,line:LINE,headFill:HEAD,headText:HEADTEXT}=documentColors(d.appearance);
  const X=await import('docx');
  const embeddedFonts=await Promise.all([['Noto Sans SC','NotoSansSC-Regular.ttf'],['Noto Sans Arabic','NotoSansArabic-Regular.ttf']].map(async ([name,file])=>{
    const response=await fetch('/fonts/'+file);if(!response.ok)throw new Error('Word 离线字体加载失败');
    return {name,data:new Uint8Array(await response.arrayBuffer()) as any};
  }));
  const wordFont={ascii:'Arial',hAnsi:'Arial',eastAsia:'Noto Sans SC',cs:'Noto Sans Arabic'};
  const hex=(color:string)=>color.replace('#','');
  const clearBorder={style:X.BorderStyle.NONE,size:0,color:'FFFFFF'};
  const clearBorders={top:clearBorder,bottom:clearBorder,left:clearBorder,right:clearBorder,insideHorizontal:clearBorder,insideVertical:clearBorder};
  const para=(text:string,bold=false,size=19,color=INK,extra:any={},strongFirstLine=false)=>new X.Paragraph({children:text.split('\n').map((part,index)=>new X.TextRun({text:part,break:index?1:undefined,bold:bold||(strongFirstLine&&index===0),size,font:wordFont,color:hex(color)})),spacing:{after:70,line:250},...extra});
  const cell=(children:any[],header=false)=>new X.TableCell({children:children.length?children:[para('')],margins:{top:100,bottom:100,left:90,right:90},shading:header?{fill:hex(HEAD)}:undefined,borders:header?{bottom:{style:X.BorderStyle.SINGLE,size:4,color:hex(GREEN)}}:undefined,verticalAlign:X.VerticalAlign.TOP});
  const fields=(pairs:[string,string][],width=5000,labelWidth=1150)=>{
    const rows=pairs.filter(([,value])=>value).flatMap(([label,value])=>splitText(value,400).map((part,index)=>new X.TableRow({cantSplit:true,children:[
      new X.TableCell({children:[para(label+(index?' (cont.)':''),false,16,MUTED)],margins:{top:0,bottom:25,left:0,right:110}}),
      new X.TableCell({children:[para(part)],margins:{top:0,bottom:25,left:0,right:0}}),
    ]})));
    return rows.length?[new X.Table({rows,width:{size:width,type:X.WidthType.DXA},layout:X.TableLayoutType.FIXED,columnWidths:[labelWidth,width-labelWidth],borders:clearBorders})]:[para('')];
  };
  const groups=documentFieldGroups(d);
  const party=(title:string,pairs:[string,string][])=>{
    const company=pairs.find(([label,value])=>label==='Buyer'&&value);
    return new X.TableCell({children:[para(title,true,17,GREEN,{spacing:{before:0,after:150},keepNext:true}),...(company?[para(company[1],true,22)]:[]),...fields(pairs.filter(pair=>pair!==company)),para('',false,2)],margins:{top:0,bottom:100,left:0,right:230}});
  };
  const tableRows=[new X.TableRow({tableHeader:true,cantSplit:true,children:d.headers.map((header,index)=>cell([para(header,true,17,HEADTEXT,{alignment:index>2?X.AlignmentType.RIGHT:X.AlignmentType.LEFT})],true))})];
  for(const row of documentRows(d)) {
    const children=[cell([para(row.number,false,18)]),cell([para(row.text,false,19,INK,{},!row.continuation)])];
    if(d.kind!=='packing') {
      const imgs=await Promise.all(row.images.map(documentImage));
      children.push(cell(imgs.length?imgs.map(i=>{const raw=Uint8Array.from(atob(i.dataUrl.split(',')[1]),c=>c.charCodeAt(0));return new X.Paragraph({children:[new X.ImageRun({data:raw,type:i.dataUrl.includes('image/png')?'png':'jpg',transformation:fitImage(i,100,120)})],spacing:{after:80}});}):[para('')]));
    }
    children.push(...row.values.map((v,i)=>cell([para(exportNumber(v,i,d),false,19,INK,{alignment:i===1&&d.kind!=='packing'?X.AlignmentType.CENTER:X.AlignmentType.RIGHT})])));
    tableRows.push(new X.TableRow({children,cantSplit:true}));
  }
  const logo=logoRef(d),logoImage=logo?await documentImage(logo):undefined;
  const logoParagraph=logoImage?new X.Paragraph({alignment:X.AlignmentType.RIGHT,children:[new X.ImageRun({data:Uint8Array.from(atob(logoImage.dataUrl.split(',')[1]),c=>c.charCodeAt(0)),type:logoImage.dataUrl.includes('image/png')?'png':'jpg',transformation:fitImage(logoImage,96,50)})]}):para('');
  const body:any[]=[
    new X.Table({rows:[new X.TableRow({children:[new X.TableCell({children:[para(d.profile.companyName,true,25)],margins:{top:0,bottom:0,left:0,right:200}}),new X.TableCell({children:[logoParagraph],margins:{top:0,bottom:0,left:0,right:0}})]})],width:{size:10466,type:X.WidthType.DXA},columnWidths:[8666,1800],borders:clearBorders}),
    para(d.title,true,44,INK,{style:'Title',spacing:{before:160,after:240},keepNext:true}),
    new X.Table({rows:[new X.TableRow({cantSplit:true,children:documentMeta(d).map(([label,value])=>new X.TableCell({children:[para(label,false,15,MUTED,{spacing:{after:70}}),para(value,true,20)],shading:{fill:hex(PALE)},margins:{top:180,bottom:130,left:200,right:180}}))})],width:{size:10466,type:X.WidthType.DXA},columnWidths:[5746,3000,1720],borders:clearBorders}),
    para('',false,8,INK,{spacing:{after:100}}),
    new X.Table({rows:[new X.TableRow({children:[party('SELLER',groups.seller),party('BUYER',groups.buyer)]})],width:{size:10466,type:X.WidthType.DXA},columnWidths:[5233,5233],borders:clearBorders}),
  ];
  if(groups.details.some(([,value])=>value))body.push(para('ORDER & SHIPPING INFORMATION',true,18,GREEN,{spacing:{before:160,after:140},keepNext:true}),...fields(groups.details,10466,2300));
  body.push(para('',false,4),new X.Table({rows:tableRows,width:{size:10466,type:X.WidthType.DXA},layout:X.TableLayoutType.FIXED,columnWidths:d.kind==='packing'?[580,3726,1200,1120,1280,1280,1280]:[580,3120,1700,750,1200,1550,1566],borders:{...clearBorders,bottom:{style:X.BorderStyle.SINGLE,size:4,color:hex(LINE)},insideHorizontal:{style:X.BorderStyle.SINGLE,size:4,color:hex(LINE)}}}),para('',false,6));
  body.push(new X.Table({alignment:X.AlignmentType.RIGHT,width:{size:5600,type:X.WidthType.DXA},columnWidths:[3300,2300],borders:clearBorders,rows:d.totals.map(([label,value],index)=>{
    const last=index===d.totals.length-1,color=last?HEADTEXT:INK;
    return new X.TableRow({cantSplit:true,children:[cell([para(label,last,last?22:19,color,{keepNext:!last})],last),cell([para(d.kind==='packing'?String(value):typeof value==='number'?money(value,d.currency):value,last,last?22:19,color,{alignment:X.AlignmentType.RIGHT,keepNext:!last})],last)]});
  })}));
  const signature=()=>para('Authorized signature: ____________________',false,18,MUTED,{spacing:{before:300,after:0}});
  if(hasCompactClosingSections(d))body.push(para('',false,8),new X.Table({rows:[new X.TableRow({cantSplit:true,children:d.sections.map((section,index)=>new X.TableCell({children:[para(section.title,true,18,GREEN,{spacing:{before:160,after:140},keepNext:true}),...fields(section.fields,5000,1400),index===d.sections.length-1?signature():para('',false,2)],margins:{top:0,bottom:0,left:0,right:230}}))})],width:{size:10466,type:X.WidthType.DXA},columnWidths:[5233,5233],borders:clearBorders}));
  else {
    const sections=d.sections.filter(section=>section.fields.some(([,value])=>value));
    sections.forEach((section,index)=>{
      const title=para(section.title,true,18,GREEN,{spacing:{before:260,after:140},keepNext:true});
      if(index!==sections.length-1){body.push(title,...fields(section.fields,10466,2300));return;}
      const parts:[string,string][]=section.fields.filter(([,value])=>value).flatMap(([label,value])=>splitText(value,400).map((part,i):[string,string]=>[label+(i?' (cont.)':''),part]));
      const preceding=parts.slice(0,-1);
      if(preceding.length)body.push(title,...fields(preceding,10466,2300));
      // The final bounded field and signature travel together, even after very long terms.
      body.push(new X.Table({width:{size:10466,type:X.WidthType.DXA},columnWidths:[10466],borders:clearBorders,rows:[new X.TableRow({cantSplit:true,children:[new X.TableCell({margins:{top:0,bottom:0,left:0,right:0},children:[...(!preceding.length?[title]:[]),...fields(parts.slice(-1),10466,2300),signature()]})]})]}));
    });
    if(!sections.length)body.push(signature());
  }
  const footer=new X.Footer({children:[new X.Paragraph({alignment:X.AlignmentType.RIGHT,children:[new X.TextRun({text:d.number+'  |  ',size:16,color:hex(MUTED)}),new X.TextRun({children:[X.PageNumber.CURRENT],size:16}),new X.TextRun({text:' / ',size:16}),new X.TextRun({children:[X.PageNumber.TOTAL_PAGES],size:16})]})]});
  const doc=new X.Document({fonts:embeddedFonts,creator:d.profile.companyName,title:`${d.title} ${d.number}`,styles:{default:{document:{run:{font:wordFont,size:19,color:hex(INK)},paragraph:{spacing:{after:70,line:250}}}}},sections:[{properties:{titlePage:true,page:{size:{width:11906,height:16838},margin:{top:920,bottom:880,left:720,right:720,header:350,footer:350}}},headers:{first:new X.Header({children:[para('',false,2)]}),default:new X.Header({children:[para(`${d.title}  |  ${d.number}`,false,16,MUTED)]})},footers:{default:footer,first:footer},children:body}]});
  return X.Packer.toBlob(doc);
}

export async function renderExcel(docs:TradeDocument[]):Promise<Blob> {
  const {default:ExcelJS}=await import('exceljs');
  const book=new ExcelJS.Workbook();book.creator='外贸报价系统 · 新版';
  for(const d of docs) {
  const {accent:GREEN,pale:PALE,line:LINE,headFill:HEAD,headText:HEADTEXT}=documentColors(d.appearance);
    const sheet=book.addWorksheet(d.kind==='packing'?'Packing List':d.kind==='ci'?'Commercial Invoice':d.kind==='pi'?'Proforma Invoice':'Quotation',{pageSetup:{paperSize:9,orientation:'landscape',fitToPage:false,scale:100,margins:{left:0.4,right:0.4,top:0.4,bottom:0.4,header:0.15,footer:0.15}},views:[{state:'frozen',ySplit:4,showGridLines:false}]});
    sheet.columns=(d.kind==='packing'?[8,46,16,13,14,14,14]:[8,48,20,12,10,16,18]).map(width=>({width}));
    const hex=(color:string)=>color.replace('#','');
    const textLines=(text:string,width:number)=>text.split('\n').reduce((count,part)=>count+Math.max(1,Math.ceil(Array.from(part).reduce((n,char)=>n+(/[^\u0000-\u00ff]/.test(char)?2:1),0)/width)),0);
    const wide=(text:string,bold=false)=>{for(const chunk of splitText(text,900)){const r=sheet.addRow([chunk]);sheet.mergeCells(r.number,1,r.number,7);r.font={name:'Arial',size:bold?12:11,bold,color:{argb:hex(bold?GREEN:INK)}};r.alignment={wrapText:true,vertical:'top'};r.height=Math.max(bold?26:22,textLines(chunk,90)*16+(bold?10:6));}};
    const company=sheet.addRow([d.profile.companyName]);sheet.mergeCells(company.number,1,company.number,6);company.font={name:'Arial',size:13,bold:true,color:{argb:hex(INK)}};company.alignment={wrapText:true,vertical:'top'};company.height=Math.max(44,textLines(d.profile.companyName,70)*18+12);
    const logo=logoRef(d);if(logo){const im=await documentImage(logo);const id=book.addImage({base64:im.dataUrl,extension:im.dataUrl.includes('image/png')?'png':'jpeg'});sheet.addImage(id,{tl:{col:6,row:company.number-1},ext:fitImage(im,86,44)});}
    const title=sheet.addRow([d.title]);sheet.mergeCells(title.number,1,title.number,7);title.font={name:'Arial',size:22,bold:true,color:{argb:hex(INK)}};title.height=Math.max(38,textLines(d.title,55)*28+8);title.alignment={wrapText:true,vertical:'top'};
    const labelRow=sheet.addRow([]),valueRow=sheet.addRow([]);labelRow.height=18;valueRow.height=24;
    documentMeta(d).forEach(([label,value],index)=>{const [start,end]=[[1,3],[4,5],[6,7]][index];for(const row of [labelRow,valueRow])sheet.mergeCells(row.number,start,row.number,end);labelRow.getCell(start).value=label;valueRow.getCell(start).value=value;valueRow.height=Math.max(valueRow.height??0,textLines(value,index===0?45:25)*16+10);});
    for(const row of [labelRow,valueRow]){row.eachCell({includeEmpty:true},cell=>{cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:hex(PALE)}};cell.font={name:'Arial',size:row===labelRow?8:11,bold:row===valueRow,color:{argb:hex(row===labelRow?MUTED:INK)}};cell.alignment={wrapText:true,vertical:'middle',indent:1};});}
    sheet.addRow([]).height=10;
    const groups=documentFieldGroups(d),partyHeader=sheet.addRow(['SELLER','','','BUYER']);sheet.mergeCells(partyHeader.number,1,partyHeader.number,3);sheet.mergeCells(partyHeader.number,4,partyHeader.number,7);partyHeader.font={name:'Arial',size:10,bold:true,color:{argb:hex(GREEN)}};partyHeader.height=22;
    const fragments=(pairs:[string,string][])=>pairs.filter(([,value])=>value).flatMap(([label,value])=>splitText(value,500).map((part,index)=>[label+(index?' (cont.)':''),part]));
    const sellers=fragments(groups.seller),buyers=fragments(groups.buyer);
    for(let index=0;index<Math.max(sellers.length,buyers.length);index++){
      const row=sheet.addRow([]);row.height=22;
      [sellers[index],buyers[index]].forEach((pair,side)=>{const [start,end]=side?[4,7]:[1,3];sheet.mergeCells(row.number,start,row.number,end);if(!pair)return;const [label,value]=pair;const cell=row.getCell(start);cell.value={richText:[{font:{name:'Arial',size:9,color:{argb:hex(MUTED)}},text:label+'  '},{font:{name:'Arial',size:11,color:{argb:hex(INK)}},text:value}]};cell.alignment={wrapText:true,vertical:'top'};row.height=Math.max(row.height??0,textLines(label+'  '+value,side?46:64)*15+6);});
    }
    if(groups.details.some(([,value])=>value)){wide('ORDER & SHIPPING INFORMATION',true);for(const [label,value] of groups.details)if(value)wide(`${label}: ${value}`);}
    sheet.addRow([]).height=12;
    const head=sheet.addRow(d.headers);head.font={name:'Arial',bold:true,color:{argb:hex(HEADTEXT)},size:11};head.fill={type:'pattern',pattern:'solid',fgColor:{argb:hex(HEAD)}};head.border={bottom:{style:'thin',color:{argb:hex(GREEN)}}};head.alignment={vertical:'middle',wrapText:true};head.height=28;
    sheet.pageSetup.printTitlesRow=`${head.number}:${head.number}`;
    const amountRows:number[]=[],printGroups:PrintRowGroup[]=[];
    for(const row of documentRows(d,300)) {
      const data:any[]=[row.number,row.text];if(d.kind!=='packing')data.push('');data.push(...row.values);
      const r=sheet.addRow(data);const lines=row.text.split('\n').reduce((sum,s)=>sum+Math.max(1,Math.ceil(Array.from(s).reduce((n,c)=>n+(/[^\u0000-\u00ff]/.test(c)?2:1),0)/35)),0);r.height=Math.min(400,Math.max(30,lines*15+12,row.images.length*94));
      r.font={name:'Arial',size:11};r.alignment={wrapText:true,vertical:'top'};
      if(d.kind!=='packing'&&!row.continuation){r.getCell(7).value={formula:`ROUND(D${r.number}*F${r.number},2)`,result:Number(row.values[3])};r.getCell(6).numFmt='0.00';r.getCell(7).numFmt='0.00';amountRows.push(r.number);}
      for(let j=0;j<row.images.length;j++){const im=await documentImage(row.images[j]),id=book.addImage({base64:im.dataUrl,extension:im.dataUrl.includes('image/png')?'png':'jpeg'});sheet.addImage(id,{tl:{col:2.1,row:r.number-1+(j*94+5)/r.height},ext:fitImage(im,120,115)});}
      r.eachCell(c=>{c.border={bottom:{style:'thin',color:{argb:hex(LINE)}}};});
    }
    if(sheet.rowCount>head.number)printGroups.push({start:head.number,end:head.number+1});
    const totalsStart=sheet.rowCount+1;
    for(let i=0;i<d.totals.length;i++){
      const [label,v]=d.totals[i],r=sheet.addRow([label,'','','','','',v]);sheet.mergeCells(r.number,1,r.number,6);r.font={name:'Arial',bold:i===d.totals.length-1,size:11,color:{argb:hex(i===d.totals.length-1?HEADTEXT:INK)}};r.height=28;r.alignment={vertical:'middle',wrapText:true};r.getCell(7).alignment={horizontal:'right',vertical:'middle'};if(i===d.totals.length-1)r.eachCell({includeEmpty:true},cell=>{cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:hex(HEAD)}};});
      if(d.kind!=='packing'){r.getCell(7).numFmt='0.00';if(i===0)r.getCell(7).value={formula:amountRows.length?`SUM(${amountRows.map(n=>`G${n}`).join(',')})`:'0',result:Number(v)};if(i===3)r.getCell(7).value={formula:`SUM(G${r.number-3}:G${r.number-1})`,result:Number(v)};}
    }
    printGroups.push({start:totalsStart,end:sheet.rowCount});
    let lastSectionStart=sheet.rowCount+1;
    for(const section of d.sections){
      if(!section.fields.some(([,value])=>value))continue;
      lastSectionStart=sheet.rowCount+1;wide(section.title,true);
      for(const [k,v] of section.fields)if(v)wide(`${k}: ${v}`);
      const sectionHeight=Array.from({length:sheet.rowCount-lastSectionStart+1},(_,i)=>sheet.getRow(lastSectionStart+i).height??15).reduce((sum,height)=>sum+height,0);
      printGroups.push({start:lastSectionStart,end:sectionHeight<=300?sheet.rowCount:Math.min(lastSectionStart+1,sheet.rowCount)});
    }
    wide('Authorized signature: ____________________');
    const closingHeight=Array.from({length:sheet.rowCount-lastSectionStart+1},(_,i)=>sheet.getRow(lastSectionStart+i).height??15).reduce((sum,height)=>sum+height,0);
    printGroups.push({start:closingHeight<=300?lastSectionStart:sheet.rowCount-1,end:sheet.rowCount});
    const rowHeights=Array.from({length:sheet.rowCount},(_,i)=>sheet.getRow(i+1).height??15);
    for(const row of spreadsheetPageBreaks(rowHeights,head.number,printGroups))sheet.getRow(row).addPageBreak();
    sheet.pageSetup.printArea=`A1:G${sheet.rowCount}`;sheet.headerFooter.oddHeader=`&L${d.number}&R${d.date} | ${d.currency}`;sheet.headerFooter.oddFooter='&RPage &P of &N';
  }
  const bytes=await book.xlsx.writeBuffer();return new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
