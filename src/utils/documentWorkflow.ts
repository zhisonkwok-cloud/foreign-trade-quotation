import { cloneLine } from './lineImages';
import type {
  Customer,
  PackingLine,
  Quote,
  QuoteLanguage,
  QuoteProfileSnapshot,
  ShippingDocument,
} from '../types';

const pad = (value: number) => String(value).padStart(2, '0');

const dateParts = (date = new Date()) => ({
  short: `${String(date.getFullYear()).slice(2)}${pad(date.getMonth() + 1)}${pad(date.getDate())}`,
  full: `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`,
  time: `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`,
});

export const createDocumentId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const createBudgetQuoteNo = () => {
  const parts = dateParts();
  return `QT-${parts.short}-${parts.time}`;
};

export const createPiNo = () => `HYJ-PI-${dateParts().full}-${dateParts().time.slice(-3)}`;
export const createCiNo = () => `HYJ-CI-${dateParts().full}-${dateParts().time.slice(-3)}`;
export const createPackingListNo = () => `HYJ-PL-${dateParts().full}-${dateParts().time.slice(-3)}`;

export const normalizeQuoteRecord = (
  quote: Quote,
  fallbackLanguage: QuoteLanguage,
  profileSnapshot: QuoteProfileSnapshot,
): Quote => {
  const now = new Date().toISOString();
  return {
    ...quote,
    id: quote.id || createDocumentId('quote'),
    lines: quote.lines.map((line) => ({ ...line })),
    profileSnapshot: quote.profileSnapshot ?? profileSnapshot,
    language: quote.language ?? fallbackLanguage,
    confirmationHistory: quote.confirmationHistory ?? [],
    submissionHistory: quote.submissionHistory ?? [],
    createdAt: quote.createdAt ?? now,
    updatedAt: quote.updatedAt ?? now,
  };
};

export const createPiFromBudget = (
  budget: Quote,
  customer: Customer,
  owner: string,
): Quote => {
  const now = new Date().toISOString();
  const piNo = createPiNo();
  return {
    ...budget,
    id: createDocumentId('pi'),
    quoteNo: piNo,
    piNo,
    type: 'Proforma Invoice',
    status: 'Draft',
    sourceQuoteId: budget.id,
    customerId: customer.id,
    customerSnapshot: { ...customer },
    confirmedAt: undefined,
    confirmedBy: undefined,
    confirmationHistory: [],
    submittedAt: undefined,
    submittedBy: undefined,
    submissionHistory: [],
    shippingDocumentId: undefined,
    lines: budget.lines.map((line) => ({ ...cloneLine(line), id: createDocumentId('line') })),
    owner,
    createdAt: now,
    updatedAt: now,
  };
};

const createPackingLine = (line: Quote['lines'][number]): PackingLine => ({
  id: createDocumentId('packing-line'),
  sourceLineId: line.id,
  description: line.description,
  descriptionZh: line.descriptionZh,
  specification: line.specification,
  quantity: line.quantity,
  unit: line.unit,
  cartonNo: '',
  packageType: 'Carton / Wooden Crate / Pallet',
});

export const createShippingDocumentFromPi = (
  pi: Quote,
  customer: Customer,
): ShippingDocument => {
  const now = new Date().toISOString();
  const ciNo = createCiNo();
  return {
    id: createDocumentId('shipping'),
    sourcePiId: pi.id ?? '',
    sourceBudgetId: pi.sourceQuoteId,
    ciNo,
    packingListNo: createPackingListNo(),
    date: now.slice(0, 10),
    status: 'Incomplete',
    language: pi.language ?? 'en',
    customerId: customer.id,
    customerSnapshot: { ...customer },
    profileSnapshot: { ...pi.profileSnapshot },
    owner: pi.owner,
    currency: pi.profileSnapshot.currency || 'USD',
    tradeTerm: pi.tradeTerm,
    paymentTerm: pi.paymentTerm,
    salesContractNo: '',
    orderNo: '',
    countryOfOrigin: 'China',
    portOfLoading: '',
    portOfDischarge: '',
    finalDestination: customer.country || '',
    shipmentMethod: '',
    consignee: customer.company || customer.contact,
    consigneeContact: customer.contact,
    consigneeEmailTel: [customer.email, customer.phone].filter(Boolean).join(' / '),
    consigneeAddress: customer.address,
    containerNo: '',
    sealNo: '',
    vesselFlight: '',
    billNo: '',
    shippingMarks: 'HYJ / Customer PO',
    measurementUnit: 'cm / kg',
    freightOtherCharges: pi.freight,
    discount: pi.discount,
    declarationNotes: 'The buyer shall verify product details, quantity, price, Incoterms, consignee and shipping information before customs clearance.',
    packingMethod: 'Export standard packaging',
    packingNotes: 'Package quantities, weights and measurements must match the actual shipment and logistics documents.',
    ciLines: pi.lines.map((line) => ({
      ...cloneLine(line),
      sourceLineId: line.id,
      id: createDocumentId('ci-line'),
      hsCode: '',
      origin: 'China',
      remark: '',
    })),
    packingLines: pi.lines.map(createPackingLine),
    createdAt: now,
    updatedAt: now,
  };
};

export const packingLineCbm = (line: PackingLine) => {
  if (!line.lengthCm || !line.widthCm || !line.heightCm) return 0;
  return (line.lengthCm * line.widthCm * line.heightCm) / 1_000_000;
};

export const shippingTotals = (document: ShippingDocument) => ({
  quantity: document.packingLines.reduce((sum, line) => sum + line.quantity, 0),
  packages: document.packingLines.reduce((sum, line) => sum + (line.packages || 0), 0),
  netWeight: document.packingLines.reduce(
    (sum, line) => sum + (line.packages || 0) * (line.netWeightPerPackageKg || 0),
    0,
  ),
  grossWeight: document.packingLines.reduce(
    (sum, line) => sum + (line.packages || 0) * (line.grossWeightPerPackageKg || 0),
    0,
  ),
  cbm: document.packingLines.reduce(
    (sum, line) => sum + (line.packages || 0) * packingLineCbm(line),
    0,
  ),
});

export const shippingValidation = (document: ShippingDocument) => {
  const issues: string[] = [];
  if (!document.ciNo.trim()) issues.push('请填写 CI 编号');
  if (!document.consignee.trim()) issues.push('请填写收货人');
  if (!document.portOfLoading.trim()) issues.push('请填写装货港');
  if (!document.portOfDischarge.trim()) issues.push('请填写卸货港');
  if (document.ciLines.some((line) => !line.hsCode.trim())) issues.push('部分产品尚未填写 HS 编码');
  if (document.packingLines.some((line) =>
    (line.grossWeightPerPackageKg || 0) < (line.netWeightPerPackageKg || 0)
  )) issues.push('存在毛重小于净重的产品');
  if (document.packingLines.some(l => l.packages === undefined || l.netWeightPerPackageKg === undefined || l.grossWeightPerPackageKg === undefined || !l.lengthCm || !l.widthCm || !l.heightCm)) issues.push('部分包装件数、尺寸或重量尚未填写');
  if (document.packingLines.some(l => l.packages !== undefined && l.quantityPerPackage !== undefined && Math.abs(l.packages * l.quantityPerPackage - l.quantity) > 0.00001)) issues.push('部分包装数量与实际出货数量不一致');
  if (document.ciLines.some(l => !Number.isFinite(l.quantity) || l.quantity <= 0 || !Number.isFinite(l.unitPrice) || l.unitPrice < 0)) issues.push('部分出货数量或价格无效');
  return issues;
};
