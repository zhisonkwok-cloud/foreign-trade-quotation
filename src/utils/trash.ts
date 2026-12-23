import type { DocumentTrashItem, Quote, ShippingDocument } from '../types';

const trashId = () => `trash-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const quoteTrashItem = (
  target: Quote,
  quotes: Quote[],
  shippingDocuments: ShippingDocument[],
  deletedBy: string,
): DocumentTrashItem => {
  const linkedPis = target.type === 'Proforma Invoice'
    ? []
    : quotes.filter((quote) => quote.sourceQuoteId === target.id && quote.type === 'Proforma Invoice');
  const groupedQuotes = target.type === 'Proforma Invoice' ? [target] : [target, ...linkedPis];
  const quoteIds = new Set(groupedQuotes.map((quote) => quote.id).filter(Boolean));
  const groupedShipping = shippingDocuments.filter((document) => quoteIds.has(document.sourcePiId));
  return {
    id: trashId(),
    kind: target.type === 'Proforma Invoice' ? 'pi-chain' : 'quote-chain',
    title: target.type === 'Proforma Invoice'
      ? `PI ${target.piNo || target.quoteNo}`
      : `报价 ${target.quoteNo}`,
    deletedAt: new Date().toISOString(),
    deletedBy,
    quotes: groupedQuotes.map((quote) => ({ ...quote, lines: quote.lines.map((line) => ({ ...line })) })),
    shippingDocuments: groupedShipping.map((document) => ({ ...document })),
  };
};

export const shippingTrashItem = (
  document: ShippingDocument,
  deletedBy: string,
): DocumentTrashItem => ({
  id: trashId(),
  kind: 'shipping',
  title: `CI ${document.ciNo} / PL ${document.packingListNo}`,
  deletedAt: new Date().toISOString(),
  deletedBy,
  quotes: [],
  shippingDocuments: [{ ...document }],
});

export const trashDocumentCount = (item: DocumentTrashItem) =>
  item.quotes.length + item.shippingDocuments.length * 2;

export const trashRestoreError = (
  item: DocumentTrashItem,
  currentQuotes: Quote[],
  currentShipping: ShippingDocument[],
) => {
  const quoteIds = new Set(currentQuotes.map((quote) => quote.id).filter(Boolean));
  const shippingIds = new Set(currentShipping.map((document) => document.id));
  if (item.quotes.some((quote) => quote.id && quoteIds.has(quote.id))) {
    return '正常列表中已存在相同内部 ID 的报价或 PI，无法覆盖恢复。';
  }
  if (item.shippingDocuments.some((document) => shippingIds.has(document.id))) {
    return '正常列表中已存在相同内部 ID 的出货文件，无法覆盖恢复。';
  }

  const restoringQuoteIds = new Set(item.quotes.map((quote) => quote.id).filter(Boolean));
  const availableQuoteIds = new Set([...quoteIds, ...restoringQuoteIds]);
  const missingBudget = item.quotes.find((quote) =>
    quote.type === 'Proforma Invoice'
      && quote.sourceQuoteId
      && !availableQuoteIds.has(quote.sourceQuoteId)
  );
  if (missingBudget) return '来源预算报价不存在，请先恢复上游预算报价。';

  const missingPi = item.shippingDocuments.find((document) => !availableQuoteIds.has(document.sourcePiId));
  if (missingPi) return '来源 PI 不存在，请先恢复上游 PI。';
  return '';
};
