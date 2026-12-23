import type {Customer,Quote,QuoteLanguage,ShippingDocument} from '../types';
import {quoteDocument,shipmentDocument} from './documentModel';
import {renderExcel} from './renderDocuments';
import {saveExport} from './exportFiles';
export async function exportQuoteWorkbook(quote:Quote,customer:Customer,language:QuoteLanguage) {
  const d=quoteDocument({...quote,language},customer);
  await saveExport(await renderExcel([d]),`${d.kind}-${d.number}.xlsx`);
}
export async function exportShippingWorkbook(document:ShippingDocument,pi:Quote) {
  await saveExport(await renderExcel([shipmentDocument(document,pi,'ci'),shipmentDocument(document,pi,'packing')]),`CI-PL-${document.ciNo}.xlsx`);
}
