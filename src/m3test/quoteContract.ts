import type { Customer, Quote, QuoteLine } from '../types';

export type M3TeamDocumentType = 'Budget Quote' | 'Product Quote' | 'Proforma Invoice';
export type M3TeamLanguage = 'en' | 'es' | 'fr' | 'ar';

export interface M3TeamCustomer {
  id: string;
  company: string;
  country: string;
  contact: string;
  email: string;
  phone: string;
  forwarder: string;
  address: string;
  owner: string;
}

export interface M3TeamQuoteLine {
  id: string;
  productId?: string;
  category: { id?: string; name: string; state: 'known' | 'unknown' };
  description: string;
  descriptionZh: string;
  localizedDescriptions?: Partial<Record<M3TeamLanguage, string>>;
  specification: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

export interface M3TeamQuoteContent {
  schemaVersion: 'm3-quote-v1';
  documentType: M3TeamDocumentType;
  quoteNo: string;
  piNo: string;
  customer: M3TeamCustomer;
  language: M3TeamLanguage;
  trade: {
    term: string;
    paymentTerm: string;
    validUntil: string;
    productionLeadTime: string;
    quotationCondition: string;
    remark: string;
  };
  pricing: {
    currency: string;
    freight: number;
    discount: number;
    lines: M3TeamQuoteLine[];
  };
}

export const isM3TeamQuoteContent = (value: unknown): value is M3TeamQuoteContent => {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<M3TeamQuoteContent>;
  return candidate.schemaVersion === 'm3-quote-v1'
    && Boolean(candidate.customer?.id)
    && Boolean(candidate.trade?.term)
    && Boolean(candidate.pricing?.currency)
    && Array.isArray(candidate.pricing?.lines);
};

const normalizeCustomer = (customer: Customer): M3TeamCustomer => ({
  id: customer.id,
  company: customer.company,
  country: customer.country,
  contact: customer.contact,
  email: customer.email,
  phone: customer.phone,
  forwarder: customer.forwarder,
  address: customer.address,
  owner: customer.owner,
});

const mapLine = (line: QuoteLine): M3TeamQuoteLine => ({
  id: line.id,
  productId: line.productId,
  category: {
    id: line.categorySnapshot?.state === 'known' ? line.categorySnapshot.id : undefined,
    name: line.categorySnapshot?.name || '未分类',
    state: line.categorySnapshot?.state ?? 'unknown',
  },
  description: line.description,
  descriptionZh: line.descriptionZh,
  localizedDescriptions: line.localizedDescriptions,
  specification: line.specification,
  quantity: line.quantity,
  unit: line.unit,
  unitPrice: line.unitPrice,
});

/**
 * M3 only uses this for explicit TEST conversion. It never reads or uploads a
 * local SQLite record by itself; callers must choose synthetic data first.
 */
export const mapQuoteToM3TeamContent = (quote: Quote, customer: Customer): M3TeamQuoteContent => ({
  schemaVersion: 'm3-quote-v1',
  documentType: quote.type,
  quoteNo: quote.quoteNo,
  piNo: quote.piNo,
  customer: normalizeCustomer(customer),
  language: quote.language ?? 'en',
  trade: {
    term: quote.tradeTerm,
    paymentTerm: quote.paymentTerm,
    validUntil: quote.validUntil,
    productionLeadTime: quote.productionLeadTime ?? '',
    quotationCondition: quote.quotationCondition ?? '',
    remark: quote.remark,
  },
  pricing: {
    currency: quote.profileSnapshot.currency,
    freight: quote.freight,
    discount: quote.discount,
    lines: quote.lines.map(mapLine),
  },
});

export const m3TeamQuoteTotal = (content: M3TeamQuoteContent) =>
  content.pricing.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)
  + content.pricing.freight
  + content.pricing.discount;

export const createSyntheticM3TeamQuote = (
  quoteNo: string,
  customer: string,
  amount: number,
  currency: string,
): M3TeamQuoteContent => ({
  schemaVersion: 'm3-quote-v1',
  documentType: 'Budget Quote',
  quoteNo: quoteNo.trim(),
  piNo: '',
  customer: {
    id: `test-customer-${quoteNo.trim().replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 80) || 'draft'}`,
    company: customer.trim(),
    country: 'TEST',
    contact: 'Synthetic buyer contact',
    email: 'buyer@example.test',
    phone: '',
    forwarder: '',
    address: 'Synthetic TEST address only',
    owner: 'M3 TEST owner',
  },
  language: 'en',
  trade: {
    term: 'EXW',
    paymentTerm: 'Synthetic TEST payment term',
    validUntil: '2026-12-31',
    productionLeadTime: 'Synthetic TEST lead time',
    quotationCondition: 'Synthetic TEST quotation condition',
    remark: 'Synthetic TEST record only',
  },
  pricing: {
    currency: currency.trim().toUpperCase(),
    freight: 0,
    discount: 0,
    lines: [{
      id: `test-line-${crypto.randomUUID()}`,
      category: { name: 'Synthetic TEST category', state: 'known' },
      description: 'Synthetic TEST quotation line',
      descriptionZh: '合成 TEST 报价项',
      specification: 'Synthetic TEST specification',
      quantity: 1,
      unit: 'set',
      unitPrice: amount,
    }],
  },
});

export const createM3TeamPiContent = (quote: M3TeamQuoteContent, piNo: string): M3TeamQuoteContent => ({
  ...quote,
  documentType: 'Proforma Invoice',
  quoteNo: piNo,
  piNo,
  pricing: { ...quote.pricing, lines: quote.pricing.lines.map((line) => ({ ...line })) },
});

export const reviseM3TeamQuoteAmount = (content: M3TeamQuoteContent, amount: number, note: string): M3TeamQuoteContent => ({
  ...content,
  trade: { ...content.trade, remark: note.trim() || content.trade.remark },
  pricing: {
    ...content.pricing,
    lines: content.pricing.lines.map((line, index) => index === 0 ? { ...line, unitPrice: amount } : { ...line }),
  },
});
