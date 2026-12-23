import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {palettes,normalizeAppearance,documentAppearance,documentColors,type HeaderStyle} from '../src/utils/appearance';
import {renderWord,renderExcel} from '../src/utils/renderDocuments';
import {quoteDocument,shipmentDocument} from '../src/utils/documentModel';
import {createPiFromBudget,createShippingDocumentFromPi} from '../src/utils/documentWorkflow';
import JSZip from 'jszip';
import ExcelJS from 'exceljs';
const luminance=(hex:string)=>hex.slice(1).match(/../g)!.map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
test('old or malformed preferences safely fall back; independent document selection remains fixed',()=>{
 assert.deepEqual(normalizeAppearance(),{system:'navy',document:'follow',header:'solid'});
 assert.deepEqual(normalizeAppearance({system:'wrong',document:'wrong',header:'wrong'} as any),normalizeAppearance());
 assert.deepEqual(documentAppearance({system:'wine',document:'copper',header:'soft'}),{palette:'copper',header:'soft'});
 assert.equal(documentAppearance({system:'ocean',document:'follow',header:'line'}).palette,'ocean');
});
test('all palette/header combinations retain legible foreground contrast',()=>{
 for(const p of palettes)for(const header of ['solid','soft','line'] as const){const c=documentColors({palette:p.id,header}),a=luminance(c.headFill),b=luminance(c.headText);assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,`${p.id}/${header}`);}
});
test('Word and Excel use every chosen header style without changing document values or page setup',async()=>{
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async(input:any,init:any)=>typeof input==='string'&&input.startsWith('/fonts/')?new Response(await readFile(new URL('../public'+input,import.meta.url))):originalFetch(input,init);
 try{
 const fixture=JSON.parse(await readFile(new URL('../fixtures/demo-fixture.json',import.meta.url),'utf8'));
 const q=structuredClone(fixture.quotes[0]);q.profileSnapshot.logoDataUrl='';delete q.profileSnapshot.logoMediaId;q.lines=q.lines.map((l:any)=>({...l,images:[],imageDataUrl:'',imageMediaId:undefined}));
 const pi=createPiFromBudget(q,fixture.customers[0],'TEST'),s=createShippingDocumentFromPi(pi,fixture.customers[0]);
 const docs=[quoteDocument(q,fixture.customers[0]),quoteDocument(pi,fixture.customers[0]),shipmentDocument(s,pi,'ci'),shipmentDocument(s,pi,'packing')];
 const out=new URL('../test-output/appearance/',import.meta.url);await mkdir(out,{recursive:true});
 const report=[];
 for(const [index,base] of docs.entries())for(const header of ['solid','soft','line'] as HeaderStyle[]){
  const palette=palettes[index+3].id,d={...base,appearance:{palette,header}},before=JSON.stringify(base),c=documentColors(d.appearance);
  const [word,excel]=await Promise.all([renderWord(d),renderExcel([d])]);
  const xml=await (await JSZip.loadAsync(await word.arrayBuffer())).file('word/document.xml')!.async('string');
  const headerXml=xml.match(/<w:tr><w:trPr><w:cantSplit\/><w:tblHeader\/>[\s\S]*?<\/w:tr>/)?.[0]??xml.slice(xml.indexOf('<w:tblHeader'),xml.indexOf('<w:tblHeader')+10000);
  assert.ok(headerXml.includes(`w:fill="${c.headFill.slice(1)}"`));assert.ok(headerXml.includes(`w:color w:val="${c.headText.slice(1)}"`));
  const book=new ExcelJS.Workbook();await book.xlsx.load(await excel.arrayBuffer());const sheet=book.worksheets[0];let head:any;
  sheet.eachRow(r=>{if(r.getCell(1).text===d.headers[0]&&r.getCell(2).text===d.headers[1])head=r});assert.ok(head);
  assert.equal(head.getCell(1).fill.fgColor.argb,c.headFill.slice(1));assert.equal(head.getCell(1).font.color.argb,c.headText.slice(1));
  assert.equal(sheet.pageSetup.scale,100);assert.equal(sheet.pageSetup.printTitlesRow,`${head.number}:${head.number}`);assert.equal(JSON.stringify(base),before);
  const name=`${d.kind}-${palette}-${header}`;await writeFile(new URL(name+'.docx',out),Buffer.from(await word.arrayBuffer()));await writeFile(new URL(name+'.xlsx',out),Buffer.from(await excel.arrayBuffer()));report.push({kind:d.kind,palette,header,headFill:c.headFill,headText:c.headText});
 }
 await writeFile(new URL('report.json',out),JSON.stringify(report,null,2));
 }finally{globalThis.fetch=originalFetch;}
});
