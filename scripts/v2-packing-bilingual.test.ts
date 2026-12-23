import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createPiFromBudget,createShippingDocumentFromPi,shippingTotals} from '../src/utils/documentWorkflow';
import {patchShipmentLine} from '../src/components/ShipmentLinesEditor';
import {shipmentDocument,documentRows} from '../src/utils/documentModel';
import {packingProductName,packingMaterial} from '../src/utils/packingDescription';
import {renderPdf,renderWord,renderExcel} from '../src/utils/renderDocuments';
import JSZip from 'jszip';
import ExcelJS from 'exceljs';

const fixture=JSON.parse(await readFile(new URL('../fixtures/demo-fixture.json',import.meta.url),'utf8'));
const pi=createPiFromBudget(fixture.quotes[0],fixture.customers[0],'TEST');
const shipment=()=>{
  const s=createShippingDocumentFromPi(pi,fixture.customers[0]);
  s.profileSnapshot={...s.profileSnapshot,logoDataUrl:'',logoMediaId:undefined};
  s.packingLines=s.packingLines.slice(0,1).map(l=>({...l,description:'Decorative wall panel',descriptionZh:'装饰墙板',material:'PVC composite; core composition to confirm',materialZh:'PVC 复合材料；芯材成分待确认'}));
  return s;
};
test('bilingual names/materials render in English then Chinese for every document language without changing source',()=>{
  const s=shipment(),before=JSON.stringify(s),totals=shippingTotals(s);
  for(const language of ['en','es','ar'] as const){
    const d=shipmentDocument({...s,language},pi,'packing');
    assert.ok(d.rows[0].text.startsWith('Decorative wall panel\n装饰墙板\nMaterial: PVC composite; core composition to confirm\n材质：PVC 复合材料；芯材成分待确认\n'));
  }
  assert.equal(JSON.stringify(s),before);assert.deepEqual(shippingTotals(s),totals);
});
test('legacy and partial notes remain readable and expose missing translations, without inventing material facts',()=>{
  assert.equal(packingMaterial({}),'Material: Pending confirmation\n材质：待确认');
  assert.equal(packingMaterial({material:'80% wool + 20% nylon'}),'Material: 80% wool + 20% nylon\n材质：待确认');
  assert.equal(packingProductName({description:'Chair',descriptionZh:''}),'Chair\n中文品名待补充');
});
test('CI product-name edits sync by source ID and preserve independently entered packing materials',()=>{
  const s=shipment();s.ciLines.reverse();const ci=s.ciLines.find(l=>l.sourceLineId===s.packingLines[0].sourceLineId)!;
  const next={...s,...patchShipmentLine(s,ci.id,{descriptionZh:'新中文品名',quantity:7})};
  assert.equal(next.packingLines[0].descriptionZh,'新中文品名');assert.equal(next.packingLines[0].quantity,7);
  assert.equal(next.packingLines[0].material,s.packingLines[0].material);assert.equal(next.packingLines[0].materialZh,s.packingLines[0].materialZh);
});
test('long bilingual material continuations preserve every character and count quantity once',()=>{
  const s=shipment();s.packingLines[0].materialZh='材质待确认；不可推定。'.repeat(200);
  const d=shipmentDocument(s,pi,'packing'),rows=documentRows(d);
  assert.equal(rows.map(r=>r.text).join(''),d.rows[0].text);
  assert.equal(rows.filter(r=>r.values.some(v=>v!=='')).length,1);
});
test('PDF, Word and single/combined Excel exports retain both names and material notes',async()=>{
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async(input:any,init:any)=>typeof input==='string'&&input.startsWith('/fonts/')?new Response(await readFile(new URL('../public'+input,import.meta.url))):originalFetch(input,init);
  try{
    const s=shipment(),d=shipmentDocument(s,pi,'packing');
    const out=new URL('../test-output/packing/',import.meta.url);await mkdir(out,{recursive:true});
    const pdf=await renderPdf(d),word=await renderWord(d),excel=await renderExcel([d]);
    const wordXml=await (await JSZip.loadAsync(await word.arrayBuffer())).file('word/document.xml')!.async('string');
    const book=new ExcelJS.Workbook();await book.xlsx.load(await excel.arrayBuffer());
    const cells:string[]=[];book.worksheets[0].eachRow(row=>row.eachCell(c=>{if(c.value!==null && c.type!==ExcelJS.ValueType.Merge)cells.push(c.text)}));
    for(const value of ['Decorative wall panel','装饰墙板','PVC composite; core composition to confirm','PVC 复合材料；芯材成分待确认']){
      assert.ok(wordXml.includes(value));assert.ok(cells.join('\n').includes(value));
    }
    const ci=shipmentDocument(s,pi,'ci');ci.rows=ci.rows.map(r=>({...r,images:[]}));
    const combined=await renderExcel([ci,d]);const both=new ExcelJS.Workbook();await both.xlsx.load(await combined.arrayBuffer());
    assert.equal(both.worksheets.length,2);assert.equal(both.worksheets[1].name,'Packing List');
    for(const [name,blob] of [['packing.pdf',pdf],['packing.docx',word],['packing.xlsx',excel],['shipment.xlsx',combined]] as const)await writeFile(new URL(name,out),Buffer.from(await blob.arrayBuffer()));
  }finally{globalThis.fetch=originalFetch;}
});
