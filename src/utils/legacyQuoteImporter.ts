import type {
  LegacyBuyerDraft,
  LegacyProductDraft,
  LegacyProductField,
  LegacySheetAnalysis,
  LegacyTermsDraft,
  LegacyWorkbookAnalysis,
} from '../types';

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_CELLS = 50_000;

const normalizeLabel = (value: string) => value
  .normalize('NFKC')
  .trim()
  .toLowerCase()
  .replace(/[\s_./\\()（）【】\[\]{}:：;；,，'"-]+/g, '');

const text = (value: unknown) => String(value ?? '').trim();

const aliases = {
  company: ['buyer', 'buyer company', 'customer', 'customer name', 'client', 'cliente', 'comprador', 'acheteur', 'client nom', 'المشتري', 'العميل', 'اسم العميل', '买方', '客户', '客户名称', '公司名称'],
  country: ['country', 'país', 'pais', 'pays', 'البلد', 'الدولة', '国家', '国家地区'],
  contact: ['contact', 'contact person', 'contacto', 'persona de contacto', 'personne de contact', 'contact client', 'جهة الاتصال', 'اسم جهة الاتصال', '联系人'],
  email: ['email', 'e-mail', 'correo', 'correo electrónico', 'courriel', 'adresse e-mail', 'البريد الإلكتروني', '邮箱', '电子邮箱'],
  phone: ['phone', 'telephone', 'tel', 'mobile', 'whatsapp', 'teléfono', 'telefono', 'téléphone', 'الهاتف', 'واتساب', '电话', '手机'],
  address: ['address', 'buyer address', 'dirección', 'direccion', 'adresse', 'العنوان', '地址', '买方地址'],
  tradeTerm: ['trade term', 'incoterm', 'terms of trade', 'término comercial', 'termino comercial', 'incoterm', 'conditions commerciales', 'شروط التجارة', 'الإنكوترمز', '贸易条款', '报价基础'],
  paymentTerm: ['payment term', 'payment terms', 'terms of payment', 'condiciones de pago', 'condition de paiement', 'conditions de paiement', 'شروط الدفع', '付款方式', '付款条款'],
  currency: ['currency', 'moneda', 'devise', 'العملة', '币种', '货币'],
  validUntil: ['valid until', 'validity', 'quotation validity', 'válido hasta', 'validez', 'validité', 'valable jusqu’au', 'صالح حتى', 'مدة الصلاحية', '有效期', '报价有效期'],
  productionLeadTime: ['lead time', 'production time', 'delivery time', 'plazo de entrega', 'tiempo de producción', 'délai de livraison', 'délai de production', 'مدة التسليم', 'مدة الإنتاج', '交货周期', '生产周期'],
  freight: ['freight', 'shipping cost', 'flete', 'coût du fret', 'cout du fret', 'الشحن', 'تكلفة الشحن', '运费'],
  discount: ['discount', 'descuento', 'remise', 'الخصم', '折扣'],
  quotationCondition: ['quotation condition', 'quotation terms', 'commercial terms', 'condiciones de cotización', 'conditions de devis', 'شروط عرض السعر', '报价条件'],
  remark: ['remark', 'remarks', 'note', 'notes', 'observaciones', 'remarques', 'ملاحظات', '备注', '说明'],
  sourceQuoteNo: ['quotation no', 'quote no', 'quotation number', 'cotización no', 'numero de devis', 'numéro de devis', 'رقم عرض السعر', '报价编号', '报价单号'],
  sourceDate: ['quotation date', 'quote date', 'fecha de cotización', 'date du devis', 'تاريخ عرض السعر', '报价日期', '日期'],
} satisfies Record<string, string[]>;

const productAliases: Record<LegacyProductField, string[]> = {
  description: ['description', 'item', 'item description', 'product', 'product name', 'producto', 'descripción', 'descripcion', 'article', 'produit', 'désignation', 'designation', 'المنتج', 'وصف المنتج', 'الصنف', '产品', '产品名称', '品名', '描述'],
  specification: ['specification', 'spec', 'size', 'model', 'especificación', 'especificacion', 'tamaño', 'taille', 'spécification', 'specification', 'المواصفات', 'المقاس', '规格', '尺寸', '型号'],
  quantity: ['quantity', 'qty', 'cantidad', 'quantité', 'quantite', 'الكمية', '数量'],
  unit: ['unit', 'uom', 'unidad', 'unité', 'unite', 'الوحدة', '单位'],
  unitPrice: ['unit price', 'price', 'precio unitario', 'prix unitaire', 'سعر الوحدة', '单价', '价格'],
};

const emptyBuyer = (): LegacyBuyerDraft => ({ company: '', country: '', contact: '', email: '', phone: '', address: '' });
const emptyTerms = (): LegacyTermsDraft => ({
  tradeTerm: '', paymentTerm: '', currency: '', validUntil: '', productionLeadTime: '', freight: '', discount: '', quotationCondition: '', remark: '', sourceQuoteNo: '', sourceDate: '',
});

const labelMatches = (candidate: string, options: string[]) => {
  const normalized = normalizeLabel(candidate);
  const labelBeforeSeparator = normalizeLabel(candidate.split(/[:：]/, 1)[0] ?? candidate);
  return options.some((option) => {
    const alias = normalizeLabel(option);
    return normalized === alias || labelBeforeSeparator === alias;
  });
};

const inlineValue = (candidate: string) => {
  const separator = candidate.search(/[:：]/);
  return separator >= 0 ? candidate.slice(separator + 1).trim() : '';
};

const adjacentValue = (matrix: string[][], row: number, column: number) => {
  const inline = inlineValue(matrix[row]?.[column] ?? '');
  if (inline) return inline;
  for (let offset = 1; offset <= 3; offset += 1) {
    const next = text(matrix[row]?.[column + offset]);
    if (next) return next;
  }
  return text(matrix[row + 1]?.[column]);
};

const findValue = (matrix: string[][], options: string[]) => {
  for (let row = 0; row < matrix.length; row += 1) {
    for (let column = 0; column < (matrix[row]?.length ?? 0); column += 1) {
      if (labelMatches(matrix[row][column], options)) return adjacentValue(matrix, row, column);
    }
  }
  return '';
};

const isoDate = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const iso = trimmed.match(/(20\d{2})[年./-](\d{1,2})[月./-](\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  const dayFirst = trimmed.match(/^(\d{1,2})[./-](\d{1,2})[./-](20\d{2})$/);
  if (dayFirst) return `${dayFirst[3]}-${dayFirst[2].padStart(2, '0')}-${dayFirst[1].padStart(2, '0')}`;
  return /^20\d{2}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : '';
};

export const parseLegacyNumber = (value: string) => {
  const normalized = value.replace(/[$￥¥€£\s,]/g, '').replace(/[−–]/g, '-');
  const match = normalized.match(/-?\d+(?:\.\d+)?/);
  if (!match) return Number.NaN;
  const parsed = Number.parseFloat(match[0]);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
};

const headerField = (value: string) =>
  (Object.keys(productAliases) as LegacyProductField[]).find((field) => labelMatches(value, productAliases[field]));

const detectHeader = (matrix: string[][]) => {
  let bestRow = -1;
  let bestMapping = { description: -1, specification: -1, quantity: -1, unit: -1, unitPrice: -1 };
  let bestScore = 0;
  matrix.slice(0, 80).forEach((row, rowIndex) => {
    const mapping = { description: -1, specification: -1, quantity: -1, unit: -1, unitPrice: -1 };
    row.forEach((cell, columnIndex) => {
      const field = headerField(cell);
      if (field && mapping[field] < 0) mapping[field] = columnIndex;
    });
    const hits = Object.values(mapping).filter((column) => column >= 0).length;
    const score = hits + (mapping.description >= 0 ? 2 : 0) + (mapping.quantity >= 0 ? 1 : 0);
    if (score > bestScore) {
      bestRow = rowIndex;
      bestMapping = mapping;
      bestScore = score;
    }
  });
  return { headerRowIndex: bestRow, mapping: bestMapping, score: bestScore };
};

export const productsFromLegacyMapping = (
  matrix: string[][],
  headerRowIndex: number,
  mapping: Record<LegacyProductField, number>,
) => {
  if (headerRowIndex < 0 || mapping.description < 0) return [];
  const products: LegacyProductDraft[] = [];
  let blankRows = 0;
  for (let rowIndex = headerRowIndex + 1; rowIndex < Math.min(matrix.length, headerRowIndex + 301); rowIndex += 1) {
    const row = matrix[rowIndex] ?? [];
    const description = text(row[mapping.description]);
    const quantity = mapping.quantity >= 0 ? text(row[mapping.quantity]) : '';
    const unitPrice = mapping.unitPrice >= 0 ? text(row[mapping.unitPrice]) : '';
    if (!description && !quantity && !unitPrice) {
      blankRows += 1;
      if (blankRows >= 3 && products.length) break;
      continue;
    }
    blankRows = 0;
    if (!description || labelMatches(description, [...aliases.freight, ...aliases.discount, ...aliases.paymentTerm])) continue;
    products.push({
      id: `legacy-${rowIndex}-${Math.random().toString(36).slice(2, 7)}`,
      description,
      specification: mapping.specification >= 0 ? text(row[mapping.specification]) : '',
      quantity,
      unit: mapping.unit >= 0 ? text(row[mapping.unit]) : '',
      unitPrice,
      sourceRow: rowIndex + 1,
    });
  }
  return products;
};

const analyzeSheet = (name: string, matrix: string[][]): LegacySheetAnalysis => {
  const detected = detectHeader(matrix);
  const buyer: LegacyBuyerDraft = {
    ...emptyBuyer(),
    company: findValue(matrix, aliases.company),
    country: findValue(matrix, aliases.country),
    contact: findValue(matrix, aliases.contact),
    email: findValue(matrix, aliases.email),
    phone: findValue(matrix, aliases.phone),
    address: findValue(matrix, aliases.address),
  };
  const sourceValidUntil = findValue(matrix, aliases.validUntil);
  const terms: LegacyTermsDraft = {
    ...emptyTerms(),
    tradeTerm: findValue(matrix, aliases.tradeTerm).toUpperCase(),
    paymentTerm: findValue(matrix, aliases.paymentTerm),
    currency: findValue(matrix, aliases.currency).toUpperCase(),
    validUntil: isoDate(sourceValidUntil),
    productionLeadTime: findValue(matrix, aliases.productionLeadTime),
    freight: findValue(matrix, aliases.freight),
    discount: findValue(matrix, aliases.discount),
    quotationCondition: findValue(matrix, aliases.quotationCondition),
    remark: findValue(matrix, aliases.remark),
    sourceQuoteNo: findValue(matrix, aliases.sourceQuoteNo),
    sourceDate: findValue(matrix, aliases.sourceDate),
  };
  const products = productsFromLegacyMapping(matrix, detected.headerRowIndex, detected.mapping);
  const buyerHits = Object.values(buyer).filter(Boolean).length;
  const termHits = Object.values(terms).filter(Boolean).length;
  const issues: string[] = [];
  if (!buyer.company && !buyer.contact) issues.push('未可靠识别买方名称或联系人');
  if (detected.headerRowIndex < 0) issues.push('未识别到产品表头');
  if (!products.length) issues.push('未识别到可用产品行');
  if (sourceValidUntil && !terms.validUntil) issues.push(`有效期“${sourceValidUntil}”需要人工确认`);
  return {
    name,
    score: detected.score * 10 + products.length * 2 + buyerHits * 3 + termHits,
    matrix,
    headerRowIndex: detected.headerRowIndex,
    columns: (matrix[detected.headerRowIndex] ?? []).map((label, index) => ({ index, label: label || `第 ${index + 1} 列` })),
    mapping: detected.mapping,
    buyer,
    terms,
    products,
    issues,
  };
};

export async function analyzeLegacyQuoteWorkbook(file: File): Promise<LegacyWorkbookAnalysis> {
  if (!/\.(xlsx|xls)$/i.test(file.name)) throw new Error('首版只支持 .xlsx 和 .xls 文件。');
  if (file.size > MAX_FILE_BYTES) throw new Error('文件超过 20MB，请拆分后再导入。');
  const XLSX = await import('xlsx');
  let workbook;
  try {
    workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellFormula: false });
  } catch {
    throw new Error('无法读取这个 Excel，文件可能已损坏、加密或格式不受支持。');
  }
  const sheets = workbook.SheetNames.map((name) => {
    const sheet = workbook.Sheets[name];
    const matrix = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, defval: '', raw: false })
      .map((row) => row.map(text));
    const cellCount = matrix.reduce((sum, row) => sum + row.length, 0);
    if (cellCount > MAX_CELLS) throw new Error(`工作表“${name}”内容过多，请拆分后再导入。`);
    return analyzeSheet(name, matrix);
  }).filter((sheet) => sheet.matrix.some((row) => row.some(Boolean)));
  if (!sheets.length) throw new Error('这个工作簿没有可识别的内容。');
  const recommendedSheetIndex = sheets.reduce((best, sheet, index) => sheet.score > sheets[best].score ? index : best, 0);
  return { fileName: file.name, sheets, recommendedSheetIndex };
}
