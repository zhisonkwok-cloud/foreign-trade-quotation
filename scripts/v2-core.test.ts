import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPiFromBudget,createShippingDocumentFromPi,shippingTotals} from '../src/utils/documentWorkflow';
import {patchShipmentLine} from '../src/components/ShipmentLinesEditor';
import {documentRows,quoteDocument,splitText} from '../src/utils/documentModel';
import {addBusinessDataIntegrity,verifyBusinessDataIntegrity} from '../src/utils/dataPackageIntegrity';
import type {Quote,Customer} from '../src/types';

const fixture=JSON.parse(readFileSync(new URL('../fixtures/demo-fixture.json',import.meta.url),'utf8'));
const quote:Quote=fixture.quotes[0],buyer:Customer=fixture.customers[0];
test('PI and CI preserve all photos but own their editable image references',()=>{
  const pi=createPiFromBudget(quote,buyer,'TEST');
  assert.deepEqual(pi.lines[0].images,quote.lines[0].images);
  pi.lines[0].images![0].fileName='edited';assert.notEqual(quote.lines[0].images![0].fileName,'edited');
  const s=createShippingDocumentFromPi(pi,buyer);s.ciLines[0].images![0].fileName='shipment';assert.equal(pi.lines[0].images![0].fileName,'edited');
  assert.equal(s.discount,-100);assert.equal(s.currency,'EUR');
});
test('actual shipment quantity follows stable source line IDs after reordering',()=>{
  const pi=createPiFromBudget(quote,buyer,'TEST'),s=createShippingDocumentFromPi(pi,buyer);
  s.ciLines.reverse();const l=s.ciLines[0],next={...s,...patchShipmentLine(s,l.id,{quantity:80,specification:'changed'})};
  assert.equal(next.packingLines.find(x=>x.sourceLineId===l.sourceLineId)?.quantity,80);
  assert.equal(next.packingLines.find(x=>x.sourceLineId===l.sourceLineId)?.specification,'changed');
  assert.equal(pi.lines.find(x=>x.id===l.sourceLineId)?.quantity,100);
});
test('continuation rows preserve every code point, photo and amount exactly once',()=>{
  const q=structuredClone(quote);q.lines=q.lines.slice(0,1);
  q.lines[0].specification='Long\n中文😀 '.repeat(1800)+'END';q.lines[0].images=Array.from({length:17},()=>({...quote.lines[0].images![0]}));
  const d=quoteDocument(q,buyer),rows=documentRows(d);
  assert.equal(rows.map(r=>r.text).join(''),d.rows[0].text);
  assert.equal(rows.flatMap(r=>r.images).length,17);
  assert.equal(rows.filter(r=>r.values.some(v=>v!=='')).length,1);
  assert.equal(splitText('\n'.repeat(1500)).join(''),'\n'.repeat(1500));
  assert.ok(splitText('\n'.repeat(1500)).every(c=>c.split('\n').length<=11));
  assert.equal(d.totals.at(-1)?.[1],175);
  assert.ok(d.sections.some(s=>s.fields.some(([label])=>label==='Account no.')));
});
test('packing totals and backup integrity are verifiable',async()=>{
  const pi=createPiFromBudget(quote,buyer,'TEST'),s=createShippingDocumentFromPi(pi,buyer);
  s.packingLines[0]={...s.packingLines[0],packages:8,lengthCm:100,widthCm:50,heightCm:20,netWeightPerPackageKg:8,grossWeightPerPackageKg:10};
  const totals=shippingTotals(s);assert.equal(totals.cbm,0.8);assert.equal(totals.netWeight,64);assert.equal(totals.grossWeight,80);
  const data=await addBusinessDataIntegrity({...fixture,type:'hyj-business-data',version:5,exportedAt:'2026-11-06'});
  await verifyBusinessDataIntegrity(data);data.quotes[0]={...data.quotes[0],discount:-999};
  await assert.rejects(()=>verifyBusinessDataIntegrity(data));
});
