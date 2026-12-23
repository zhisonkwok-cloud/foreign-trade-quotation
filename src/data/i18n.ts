import type { QuoteLanguage, QuoteStatus, QuoteType } from '../types';

export const quoteLanguages: Array<{ code: QuoteLanguage; label: string; shortLabel: string }> = [
  { code: 'en', label: '英文报价', shortLabel: 'EN' },
  { code: 'es', label: '西语报价', shortLabel: 'ES' },
  { code: 'fr', label: '法语报价', shortLabel: 'FR' },
  { code: 'ar', label: '阿拉伯语报价', shortLabel: 'AR' },
];

export const quoteTypeLabels: Record<QuoteType, string> = {
  'Budget Quote': '预算报价',
  'Product Quote': '产品报价',
  'Proforma Invoice': '形式发票 PI',
};

export const quoteDocumentTitles: Record<QuoteType, Record<QuoteLanguage, string>> = {
  'Budget Quote': {
    en: 'BUDGET QUOTATION',
    es: 'COTIZACION PRESUPUESTARIA',
    fr: 'DEVIS BUDGETAIRE',
    ar: 'عرض سعر تقديري',
  },
  'Product Quote': {
    en: 'PRODUCT QUOTATION',
    es: 'COTIZACION DE PRODUCTO',
    fr: 'DEVIS PRODUIT',
    ar: 'عرض سعر المنتج',
  },
  'Proforma Invoice': {
    en: 'PROFORMA INVOICE',
    es: 'FACTURA PROFORMA',
    fr: 'FACTURE PROFORMA',
    ar: 'فاتورة أولية',
  },
};

export const statusLabels: Record<QuoteStatus, string> = {
  Draft: '草稿',
  'Needs Review': '需内部复核',
  'Ready to Send': '可发送',
  Sent: '已发送',
  Won: '已成交',
};

export const paymentTermLabels: Record<string, string> = {
  '100% T/T advance': '100% 电汇预付',
  '50% deposit by T/T, balance before shipment': '50% 定金，发货前付尾款',
  '70% deposit by T/T before production, 30% balance before loading':
    '生产前付 70% 定金，装柜前付 30% 尾款',
  'Pay a 50% deposit for production': '支付 50% 定金后安排生产',
};

export const paymentTermTranslations: Record<string, Record<QuoteLanguage, string>> = {
  '100% T/T advance': {
    en: '100% T/T advance',
    es: '100% T/T por adelantado',
    fr: '100 % T/T a l’avance',
    ar: '100٪ تحويل بنكي مقدم',
  },
  '50% deposit by T/T, balance before shipment': {
    en: '50% deposit by T/T, balance before shipment',
    es: '50% de deposito por T/T, saldo antes del envio',
    fr: '50 % d’acompte par T/T, solde avant expedition',
    ar: '50٪ دفعة مقدمة بالتحويل البنكي، والباقي قبل الشحن',
  },
  '70% deposit by T/T before production, 30% balance before loading': {
    en: '70% deposit by T/T before production, 30% balance before loading',
    es: '70% de deposito por T/T antes de la produccion, 30% antes de la carga',
    fr: '70 % d’acompte par T/T avant production, 30 % avant chargement',
    ar: '70٪ دفعة مقدمة قبل الإنتاج، و30٪ قبل التحميل',
  },
  'Pay a 50% deposit for production': {
    en: 'Pay a 50% deposit for production',
    es: 'Pagar un deposito del 50% para iniciar la produccion',
    fr: 'Payer un acompte de 50 % pour lancer la production',
    ar: 'دفع 50٪ كدفعة مقدمة لبدء الإنتاج',
  },
};

export const invoiceCopy: Record<
  QuoteLanguage,
  {
    livePreview: string;
    invoiceTitle: string;
    soldTo: string;
    piNo: string;
    date: string;
    paymentTerm: string;
    forwarder: string;
    description: string;
    qty: string;
    specification: string;
    unitPrice: string;
    amount: string;
    subtotal: string;
    shipping: string;
    discount: string;
    total: string;
    beneficiary: string;
    bankName: string;
    swiftCode: string;
    accountNo: string;
    remark: string;
    buyer: string;
    seller: string;
    web: string;
    address: string;
    contactPerson: string;
  }
> = {
  en: {
    livePreview: '实时预览',
    invoiceTitle: 'PROFORMA INVOICE',
    soldTo: 'SOLD TO',
    piNo: 'P/I No.',
    date: 'Date',
    paymentTerm: 'Payment Term',
    forwarder: 'Forwarder',
    description: 'Description',
    qty: 'Qty',
    specification: 'Specification',
    unitPrice: 'Unit Price',
    amount: 'Amount',
    subtotal: 'Subtotal',
    shipping: 'Shipping Costs',
    discount: 'Discount',
    total: 'TOTAL',
    beneficiary: 'Beneficiary',
    bankName: 'BANK NAME',
    swiftCode: 'Swift Code',
    accountNo: 'Account No.',
    remark: 'Remark',
    buyer: 'The Buyer',
    seller: 'The Seller',
    web: 'web',
    address: 'address',
    contactPerson: 'Contact Person',
  },
  es: {
    livePreview: '实时预览',
    invoiceTitle: 'FACTURA PROFORMA',
    soldTo: 'CLIENTE',
    piNo: 'No. PI',
    date: 'Fecha',
    paymentTerm: 'Condiciones de pago',
    forwarder: 'Transitario',
    description: 'Descripcion',
    qty: 'Cant.',
    specification: 'Espec.',
    unitPrice: 'P. unit.',
    amount: 'Importe',
    subtotal: 'Subtotal',
    shipping: 'Costo de envio',
    discount: 'Descuento',
    total: 'TOTAL',
    beneficiary: 'Beneficiario',
    bankName: 'BANCO',
    swiftCode: 'Codigo Swift',
    accountNo: 'No. de cuenta',
    remark: 'Observacion',
    buyer: 'Comprador',
    seller: 'Vendedor',
    web: 'web',
    address: 'direccion',
    contactPerson: 'Persona de contacto',
  },
  fr: {
    livePreview: '实时预览',
    invoiceTitle: 'FACTURE PROFORMA',
    soldTo: 'CLIENT',
    piNo: 'No. PI',
    date: 'Date',
    paymentTerm: 'Conditions de paiement',
    forwarder: 'Transitaire',
    description: 'Description',
    qty: 'Qté',
    specification: 'Spec.',
    unitPrice: 'P.U.',
    amount: 'Montant',
    subtotal: 'Sous-total',
    shipping: 'Frais de transport',
    discount: 'Remise',
    total: 'TOTAL',
    beneficiary: 'Beneficiaire',
    bankName: 'BANQUE',
    swiftCode: 'Code Swift',
    accountNo: 'No. de compte',
    remark: 'Remarque',
    buyer: 'Acheteur',
    seller: 'Vendeur',
    web: 'web',
    address: 'adresse',
    contactPerson: 'Contact',
  },
  ar: {
    livePreview: '实时预览',
    invoiceTitle: 'فاتورة أولية',
    soldTo: 'المشتري',
    piNo: 'رقم الفاتورة الأولية',
    date: 'التاريخ',
    paymentTerm: 'شروط الدفع',
    forwarder: 'وكيل الشحن',
    description: 'الوصف',
    qty: 'الكمية',
    specification: 'المواصفات',
    unitPrice: 'سعر الوحدة',
    amount: 'المبلغ',
    subtotal: 'المجموع الفرعي',
    shipping: 'تكاليف الشحن',
    discount: 'الخصم',
    total: 'الإجمالي',
    beneficiary: 'المستفيد',
    bankName: 'اسم البنك',
    swiftCode: 'رمز سويفت',
    accountNo: 'رقم الحساب',
    remark: 'ملاحظة',
    buyer: 'المشتري',
    seller: 'البائع',
    web: 'الموقع',
    address: 'العنوان',
    contactPerson: 'جهة الاتصال',
  },
};

export const localeByLanguage: Record<QuoteLanguage, string> = {
  en: 'en-US',
  es: 'es-ES',
  fr: 'fr-FR',
  ar: 'ar-SA',
};
