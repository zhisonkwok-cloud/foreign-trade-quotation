import type { Customer, Quote, QuoteLineImage, QuoteProfileSnapshot, ShippingDocument } from '../types';
import { invoiceCopy, paymentTermTranslations, quoteDocumentTitles } from '../data/i18n';
import { lineAmount, subtotal, total, roundCurrency } from './calculations';
import { packingLineCbm, shippingTotals } from './documentWorkflow';
import { quoteLineDescription } from './quoteLineDescription';
import { lineImages } from './lineImages';
import { packingProductName, packingMaterial } from './packingDescription';

export type DocumentKind = 'quote' | 'pi' | 'ci' | 'packing';
export interface DocumentRow {
  number: number; text: string; images: QuoteLineImage[];
  values: (string | number)[];
}
export interface TradeDocument {
  appearance?: import('./appearance').DocumentAppearance;
  kind: DocumentKind; title: string; number: string; date: string; currency: string;
  profile: QuoteProfileSnapshot; language: string; status: string;
  fields: [string, string][]; headers: string[]; rows: DocumentRow[];
  totals: [string, string | number][];
  sections: {title: string; fields: [string, string][]}[];
}
const fmt = (n: number) => Number.isFinite(n) ? n.toFixed(2) : '';
const value = (v: unknown) => v === null || v === undefined ? '' : String(v);
const customerFields = (c: Customer): [string, string][] => [
  ['Buyer',c.company],['Contact',c.contact],['Country / region',c.country],
  ['Email',c.email],['Phone',c.phone],['Address',c.address],['Forwarder',c.forwarder],
];
const sellerFields = (p: QuoteProfileSnapshot): [string,string][] => [
  ['Seller',p.companyName],['Address',p.address],['Website',p.website],
  ['Contact',p.contactName],['Email',p.email],['Phone',p.phone],
];
const bankFields = (p: QuoteProfileSnapshot): [string,string][] => [
  ['Beneficiary',p.beneficiary],['Bank',p.bankName],['Bank address',p.bankAddress],
  ['SWIFT',p.swiftCode],['Account no.',p.accountNo],['Payment note',p.paymentNote],
];
export function quoteDocument(q: Quote, customer: Customer): TradeDocument {
  const lang=q.language ?? 'en'; const c=invoiceCopy[lang];
  return {
    kind:q.type==='Proforma Invoice'?'pi':'quote', title:quoteDocumentTitles[q.type][lang],
    number:q.type==='Proforma Invoice'?q.piNo:q.quoteNo,
    date:(q.createdAt ?? '').slice(0,10), currency:q.profileSnapshot.currency || 'USD',
    profile:q.profileSnapshot,language:lang,status:q.confirmedAt?'Confirmed':q.status,
    fields:[...sellerFields(q.profileSnapshot),...customerFields(customer),['Prepared by',q.owner]],
    headers:['No.',`${c.description} / ${c.specification}`,'Product images',c.qty,'Unit',c.unitPrice,c.amount],
    rows:q.lines.map((l,i)=>({number:i+1,text:[quoteLineDescription(l,lang),l.specification].filter(Boolean).join('\n'),images:lineImages(l),values:[l.quantity,l.unit,l.unitPrice,lineAmount(l)]})),
    totals:[[c.subtotal,subtotal(q)],[c.shipping,q.freight],[c.discount,q.discount],[c.total,total(q)]],
    sections:[{title:'TERMS & CONDITIONS',fields:[['Incoterms',q.tradeTerm],[c.paymentTerm,paymentTermTranslations[q.paymentTerm]?.[lang] ?? q.paymentTerm],['Valid until',q.validUntil],['Production lead time',q.productionLeadTime ?? ''],['Quotation conditions',q.quotationCondition ?? ''],['Remarks',q.remark]]},{title:'BANK DETAILS',fields:bankFields(q.profileSnapshot)}],
  };
}
export function shipmentDocument(s: ShippingDocument, pi: Quote, kind:'ci'|'packing'): TradeDocument {
  const packing=kind==='packing', totals=shippingTotals(s), subtotal=roundCurrency(s.ciLines.reduce((n,l)=>n+lineAmount(l),0));
  const shippingFields:[string,string][]=[['Source PI',pi.piNo],['Sales contract',s.salesContractNo],['Customer order',s.orderNo],['Incoterms',s.tradeTerm],['Payment terms',s.paymentTerm],['Consignee',s.consignee],['Consignee contact',s.consigneeContact],['Consignee email / tel',s.consigneeEmailTel],['Consignee address',s.consigneeAddress],['Port of loading',s.portOfLoading],['Port of discharge',s.portOfDischarge],['Final destination',s.finalDestination],['Transport',s.shipmentMethod],['Country of origin',s.countryOfOrigin]];
  const packFields:[string,string][]=[['Container no.',s.containerNo],['Seal no.',s.sealNo],['Vessel / flight',s.vesselFlight],['B/L / AWB',s.billNo],['Shipping marks',s.shippingMarks],['Packing method',s.packingMethod],['Measurement units',s.measurementUnit],['Packing notes',s.packingNotes]];
  return {
    kind,title:packing?'PACKING LIST':'COMMERCIAL INVOICE',number:packing?s.packingListNo:s.ciNo,date:s.date,currency:s.currency,
    profile:s.profileSnapshot,language:s.language,status:s.status,
    fields:[...sellerFields(s.profileSnapshot),...customerFields(s.customerSnapshot),...shippingFields],
    headers:packing?['No.','Description / packing details','Qty / unit','Packages','N.W. kg','G.W. kg','CBM']:['No.','Description / specification','Product images','Qty','Unit','Unit price','Amount'],
    rows:packing?s.packingLines.map((l,i)=>({number:i+1,text:[packingProductName(l),packingMaterial(l),l.specification,`Carton no.: ${l.cartonNo}`,`Package type: ${l.packageType}`,`Qty / package: ${value(l.quantityPerPackage)}`,`Size / package (cm): ${value(l.lengthCm)} × ${value(l.widthCm)} × ${value(l.heightCm)}`,`N.W. / package (kg): ${value(l.netWeightPerPackageKg)}`,`G.W. / package (kg): ${value(l.grossWeightPerPackageKg)}`,`Volume / package (m³): ${packingLineCbm(l).toFixed(3)}`].join('\n'),images:[],values:[`${l.quantity} ${l.unit}`,l.packages ?? '',l.netWeightPerPackageKg===undefined?'':fmt((l.packages ?? 0)*l.netWeightPerPackageKg),l.grossWeightPerPackageKg===undefined?'':fmt((l.packages ?? 0)*l.grossWeightPerPackageKg),l.packages===undefined?'':((l.packages ?? 0)*packingLineCbm(l)).toFixed(3)]})):s.ciLines.map((l,i)=>({number:i+1,text:[quoteLineDescription(l,s.language),l.specification,`HS code: ${l.hsCode}`,`Origin: ${l.origin}`,l.remark?`Remark: ${l.remark}`:''].filter(Boolean).join('\n'),images:lineImages(l),values:[l.quantity,l.unit,l.unitPrice,lineAmount(l)]})),
    totals:packing?[[`Quantity (${[...new Set(s.packingLines.map(l=>l.unit))].join(' / ')})`,totals.quantity],['Packages',totals.packages],['Net weight (kg)',totals.netWeight.toFixed(2)],['Gross weight (kg)',totals.grossWeight.toFixed(2)],['Volume (m³)',totals.cbm.toFixed(3)]]:[['Subtotal',subtotal],['Other charges',s.freightOtherCharges],['Discount',s.discount ?? 0],['Total',roundCurrency(subtotal+s.freightOtherCharges+(s.discount ?? 0))]],
    sections:packing?[{title:'SHIPMENT & PACKING',fields:packFields}]:[{title:'SHIPMENT DETAILS',fields:packFields},{title:'DECLARATION / NOTES',fields:[['Notes',s.declarationNotes]]},{title:'BANK DETAILS',fields:bankFields(s.profileSnapshot)}],
  };
}
// Chunk by Unicode code points without dropping any content. Each bounded row can move to a new page.
export function splitText(text: string, max=500): string[] {
  const chars=Array.from(text); if(!chars.length)return [''];
  const chunks:string[]=[];let start=0;
  while(start<chars.length){
    let end=Math.min(start+max,chars.length),breaks=0;
    for(let i=start;i<end;i++)if(chars[i]==='\n'&&++breaks>=10){end=i+1;break;}
    // Keep ordinary words together at continuation boundaries, including the separating whitespace.
    if(end<chars.length&&!/\s/.test(chars[end-1])&&!/\s/.test(chars[end])){
      for(let i=end-1;i>start+max*0.6;i--)if(/\s/.test(chars[i])){end=i+1;break;}
    }
    chunks.push(chars.slice(start,end).join(''));start=end;
  }
  return chunks;
}
export function documentRows(d:TradeDocument, chunkSize=500) {
  return d.rows.flatMap(row=>{
    const texts=splitText(row.text,chunkSize), count=Math.max(texts.length,Math.ceil(row.images.length/2),1);
    return Array.from({length:count},(_,i)=>({
      number:i===0?String(row.number):`${row.number} (cont.)`,text:texts[i] ?? '',images:row.images.slice(i*2,i*2+2),
      values:i===0?row.values:row.values.map(()=>''), continuation:i>0,
    }));
  });
}
