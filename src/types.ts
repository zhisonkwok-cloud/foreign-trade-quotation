import type { LucideIcon } from 'lucide-react';

export type TradeTerm = string;
export type QuoteType = 'Budget Quote' | 'Product Quote' | 'Proforma Invoice';
export type QuoteStatus = 'Draft' | 'Needs Review' | 'Ready to Send' | 'Sent' | 'Won';
export type QuoteLanguage = 'en' | 'es' | 'fr' | 'ar';
export type ShippingDocumentStatus = 'Draft' | 'Incomplete' | 'Ready' | 'Exported';
export type RuleSetStatus = 'draft' | 'published' | 'retired';
export type RuleSeverity = 'info' | 'warning' | 'critical';
export type RuleEffect = 'notice' | 'require_review' | 'block';
export type RuleWorkflowStage = 'terms' | 'confirm' | 'submit' | 'pi_confirm';
export type RuleConditionField = 'discount' | 'freight' | 'currency' | 'tradeTerm' | 'lineCategoryState';
export type RuleConditionOperator = 'equals' | 'not_equals' | 'greater_than' | 'less_than';

export interface NavItem {
  id: AppView;
  label: string;
  icon: LucideIcon;
}

export type AppView =
  | 'dashboard'
  | 'quotes'
  | 'products'
  | 'customers'
  | 'templates'
  | 'rules'
  | 'approvals'
  | 'files'
  | 'shipping'
  | 'trash'
  | 'settings';

export interface CurrentUserProfile {
  name: string;
  email: string;
  phoneOrWhatsApp: string;
  completedAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  category: string;
  name: string;
  nameZh: string;
  localizedNames: Record<QuoteLanguage, string>;
  specification: string;
  material: string;
  surface: string;
  unit: string;
  unitPrice: number;
  moq: number;
  weight: string;
  tradeBasis: TradeTerm;
  packing: string;
  source: string;
}

export interface ProductCategory {
  id: string;
  name: string;
  createdAt: string;
}

export interface Customer {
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

export interface QuoteLine {
  id: string;
  productId?: string;
  categoryId?: string;
  categorySnapshot?: QuoteCategorySnapshot;
  description: string;
  descriptionZh: string;
  localizedDescriptions?: Partial<Record<QuoteLanguage, string>>;
  specification: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  image?: QuoteLineImage;
  images?: QuoteLineImage[];
}

export interface QuoteLineImage {
  dataUrl?: string;
  mediaId?: string;
  fileName: string;
  mimeType: string;
  byteSize?: number;
}

export interface QuoteProfile {
  id: string;
  name: string;
  version?: number;
  versionUpdatedAt?: string;
  isDefault: boolean;
  companyName: string;
  companyNameZh: string;
  logoDataUrl: string;
  logoMediaId?: string;
  logoMimeType?: string;
  logoFileName?: string;
  logoByteSize?: number;
  website: string;
  address: string;
  contactName: string;
  email: string;
  phone: string;
  beneficiary: string;
  bankName: string;
  bankAddress: string;
  swiftCode: string;
  accountNo: string;
  currency: string;
  paymentNote: string;
}

export type QuoteProfileSnapshot = Omit<QuoteProfile, 'isDefault'>;

export interface QuoteCategorySnapshot {
  id?: string;
  name: string;
  state: 'known' | 'unknown';
}

export interface QuoteProfileVersion {
  id: string;
  profileId: string;
  version: number;
  snapshot: QuoteProfileSnapshot;
  createdAt: string;
  createdBy: string;
}

export interface RuleScope {
  documentTypes?: QuoteType[];
  workflowStages?: RuleWorkflowStage[];
  profileIds?: string[];
  productIds?: string[];
  categoryIds?: string[];
  tradeTerms?: TradeTerm[];
  currencies?: string[];
}

export interface RuleCondition {
  field: RuleConditionField;
  operator: RuleConditionOperator;
  value: string | number;
}

export interface BusinessRule {
  id: string;
  code: string;
  title: string;
  body: string;
  internalNote: string;
  enabled: boolean;
  order: number;
  severity: RuleSeverity;
  effect: RuleEffect;
  scope: RuleScope;
  conditionMode: 'all' | 'any';
  conditions: RuleCondition[];
  origin?: 'legacy_builtin' | 'local';
}

export interface RuleSet {
  id: string;
  name: string;
  version: number;
  status: RuleSetStatus;
  effectiveFrom?: string;
  effectiveUntil?: string;
  changeReason: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  publishedAt?: string;
  publishedBy?: string;
  supersedesVersion?: number;
  rules: BusinessRule[];
}

export interface RuleEvaluationResult {
  id: string;
  source: 'system' | 'rule';
  code: string;
  title: string;
  body: string;
  severity: RuleSeverity;
  effect: RuleEffect;
  order: number;
  lineIds: string[];
}

export interface RuleEvaluationSnapshot {
  ruleSetId?: string;
  ruleSetVersion?: number;
  evaluatedAt: string;
  engineVersion: string;
  source: 'legacy_builtin' | 'published';
  inputSummary: {
    currency: string;
    tradeTerm: TradeTerm;
    discount: number;
    freight: number;
    lineCount: number;
  };
  results: RuleEvaluationResult[];
}

export interface AppPreferences {
  appearance?: import('./utils/appearance').Appearance;
  defaultLanguage: QuoteLanguage;
  paymentTerms: string[];
  tradeTerms: TradeTerm[];
  defaultProfileId: string;
  showChineseDescription: boolean;
}

export interface Quote {
  id?: string;
  quoteNo: string;
  piNo: string;
  customerId: string;
  owner: string;
  type: QuoteType;
  tradeTerm: TradeTerm;
  paymentTerm: string;
  status: QuoteStatus;
  validUntil: string;
  lines: QuoteLine[];
  freight: number;
  discount: number;
  productionLeadTime?: string;
  quotationCondition?: string;
  remark: string;
  profileId: string;
  profileVersion?: number | 'legacy';
  profileSnapshot: QuoteProfileSnapshot;
  customerSnapshot?: Customer;
  language?: QuoteLanguage;
  sourceQuoteId?: string;
  confirmedAt?: string;
  confirmedBy?: string;
  confirmationHistory?: Array<{ confirmedAt: string; confirmedBy: string }>;
  submittedAt?: string;
  submittedBy?: string;
  submissionHistory?: Array<{
    submittedAt: string;
    submittedBy: string;
    status: Extract<QuoteStatus, 'Needs Review' | 'Ready to Send'>;
  }>;
  ruleEvaluationSnapshot?: RuleEvaluationSnapshot;
  shippingDocumentId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CommercialInvoiceLine extends QuoteLine {
  sourceLineId?: string;
  hsCode: string;
  origin: string;
  remark: string;
}

export interface PackingLine {
  id: string;
  sourceLineId: string;
  description: string;
  descriptionZh: string;
  /** Bilingual material notes, kept independently from the confirmed PI. */
  material?: string;
  materialZh?: string;
  specification: string;
  quantity: number;
  unit: string;
  cartonNo: string;
  packages?: number;
  quantityPerPackage?: number;
  packageType: string;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  netWeightPerPackageKg?: number;
  grossWeightPerPackageKg?: number;
}

export interface ShippingDocument {
  id: string;
  sourcePiId: string;
  sourceBudgetId?: string;
  ciNo: string;
  packingListNo: string;
  date: string;
  status: ShippingDocumentStatus;
  language: QuoteLanguage;
  customerId: string;
  customerSnapshot: Customer;
  profileSnapshot: QuoteProfileSnapshot;
  owner: string;
  currency: string;
  tradeTerm: TradeTerm;
  paymentTerm: string;
  salesContractNo: string;
  orderNo: string;
  countryOfOrigin: string;
  portOfLoading: string;
  portOfDischarge: string;
  finalDestination: string;
  shipmentMethod: string;
  consignee: string;
  consigneeContact: string;
  consigneeEmailTel: string;
  consigneeAddress: string;
  containerNo: string;
  sealNo: string;
  vesselFlight: string;
  billNo: string;
  shippingMarks: string;
  measurementUnit: string;
  freightOtherCharges: number;
  discount?: number;
  declarationNotes: string;
  packingMethod: string;
  packingNotes: string;
  ciLines: CommercialInvoiceLine[];
  packingLines: PackingLine[];
  createdAt: string;
  updatedAt: string;
}

export type TrashItemKind = 'quote-chain' | 'pi-chain' | 'shipping';

export interface DocumentTrashItem {
  id: string;
  kind: TrashItemKind;
  title: string;
  deletedAt: string;
  deletedBy: string;
  quotes: Quote[];
  shippingDocuments: ShippingDocument[];
}

export type LegacyProductField = 'description' | 'specification' | 'quantity' | 'unit' | 'unitPrice';

export interface LegacyBuyerDraft {
  company: string;
  country: string;
  contact: string;
  email: string;
  phone: string;
  address: string;
}

export interface LegacyTermsDraft {
  tradeTerm: string;
  paymentTerm: string;
  currency: string;
  validUntil: string;
  productionLeadTime: string;
  freight: string;
  discount: string;
  quotationCondition: string;
  remark: string;
  sourceQuoteNo: string;
  sourceDate: string;
}

export interface LegacyProductDraft {
  id: string;
  description: string;
  specification: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  sourceRow: number;
}

export interface LegacySheetAnalysis {
  name: string;
  score: number;
  matrix: string[][];
  headerRowIndex: number;
  columns: Array<{ index: number; label: string }>;
  mapping: Record<LegacyProductField, number>;
  buyer: LegacyBuyerDraft;
  terms: LegacyTermsDraft;
  products: LegacyProductDraft[];
  issues: string[];
}

export interface LegacyWorkbookAnalysis {
  fileName: string;
  sheets: LegacySheetAnalysis[];
  recommendedSheetIndex: number;
}

export interface RecentQuote {
  quoteNo: string;
  customer: string;
  country: string;
  total: number;
  status: QuoteStatus;
  owner: string;
  updatedAt: string;
}

export interface DashboardQuote {
  id?: string;
  quoteNo: string;
  customerId: string;
  customer: string;
  country: string;
  total: number;
  currency: 'USD' | 'EUR';
  status: QuoteStatus;
  owner: string;
  updatedAt: string;
  type: QuoteType;
  language: QuoteLanguage;
  sourceQuoteNo?: string;
  confirmed?: boolean;
}

export interface DashboardTask {
  id: string;
  title: string;
  detail: string;
  due: string;
  urgent?: boolean;
}

export interface CustomerFollowUp {
  id: string;
  customer: string;
  quoteNo: string;
  summary: string;
  idleDays: number;
}

export interface PriceAlert {
  product: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface ImportIssue {
  row: number;
  message: string;
}

export interface ImportResult<T> {
  records: T[];
  issues: ImportIssue[];
  totalRows: number;
}

export interface InquiryImportResult {
  customer?: Omit<Customer, 'id'>;
  lines: QuoteLine[];
  issues: ImportIssue[];
  totalRows: number;
}

export interface ImportFeedback {
  tone: 'success' | 'warning' | 'error';
  title: string;
  detail: string;
}
