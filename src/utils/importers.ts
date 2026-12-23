import type {
  Customer,
  ImportResult,
  InquiryImportResult,
  Product,
  QuoteLanguage,
  QuoteLine,
  TradeTerm,
} from '../types';

type WorkbookRow = Record<string, unknown>;

const languageCodes: QuoteLanguage[] = ['en', 'es', 'fr', 'ar'];
const tradeTerms: TradeTerm[] = ['EXW', 'FOB', 'CIF', 'DDP', 'FCA'];

const normalize = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[\s_./\\()（）【】\[\]-]+/g, '');

const asText = (value: unknown) => String(value ?? '').trim();

const asNumber = (value: unknown, fallback = 0) => {
  const normalized = asText(value).replace(/[$￥¥€,\s]/g, '');
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const valueFrom = (row: WorkbookRow, aliases: string[]) => {
  const aliasSet = new Set(aliases.map(normalize));
  const key = Object.keys(row).find((candidate) => aliasSet.has(normalize(candidate)));
  return key ? row[key] : '';
};

const textFrom = (row: WorkbookRow, aliases: string[], fallback = '') =>
  asText(valueFrom(row, aliases)) || fallback;

const numberFrom = (row: WorkbookRow, aliases: string[], fallback = 0) =>
  asNumber(valueFrom(row, aliases), fallback);

const slug = (value: string) =>
  value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'record';

const readRows = async (file: File): Promise<WorkbookRow[]> => {
  const XLSX = await import('xlsx');
  const workbook = file.name.toLowerCase().endsWith('.csv')
    ? XLSX.read(await file.text(), { type: 'string' })
    : XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!firstSheet) return [];
  return XLSX.utils.sheet_to_json<WorkbookRow>(firstSheet, {
    defval: '',
    raw: false,
  });
};

const localizedNames = (row: WorkbookRow, fallback: string) =>
  languageCodes.reduce<Record<QuoteLanguage, string>>(
    (result, language) => {
      const aliases: Record<QuoteLanguage, string[]> = {
        en: ['name en', 'english name', '英文名称', '英文品名'],
        es: ['name es', 'spanish name', '西班牙语名称', '西语名称'],
        fr: ['name fr', 'french name', '法语名称'],
        ar: ['name ar', 'arabic name', '阿拉伯语名称'],
      };
      result[language] = textFrom(row, aliases[language], fallback);
      return result;
    },
    { en: fallback, es: fallback, fr: fallback, ar: fallback },
  );

export async function importCustomers(file: File, defaultOwner: string): Promise<ImportResult<Customer>> {
  const rows = await readRows(file);
  const records: Customer[] = [];
  const issues: ImportResult<Customer>['issues'] = [];

  rows.forEach((row, index) => {
    const company = textFrom(row, ['company', 'customer', 'customer name', '客户', '客户名称', '公司', '公司名称']);
    if (!company) {
      issues.push({ row: index + 2, message: '缺少客户名称，已跳过' });
      return;
    }

    const country = textFrom(row, ['country', '国家', '地区'], '未填写');
    records.push({
      id: `c-import-${slug(company)}-${index + 1}`,
      company,
      country,
      contact: textFrom(row, ['contact', 'contact person', '联系人', '姓名']),
      email: textFrom(row, ['email', 'e-mail', '邮箱', '电子邮箱']),
      phone: textFrom(row, ['phone', 'mobile', 'tel', '电话', '手机']),
      forwarder: textFrom(row, ['forwarder', 'shipping agent', '货代', '货运代理']),
      address: textFrom(row, ['address', '地址']),
      owner: textFrom(row, ['owner', 'sales', '负责人', '业务员'], defaultOwner),
    });
  });

  return { records, issues, totalRows: rows.length };
}

export async function importProducts(file: File): Promise<ImportResult<Product>> {
  const rows = await readRows(file);
  const records: Product[] = [];
  const issues: ImportResult<Product>['issues'] = [];

  rows.forEach((row, index) => {
    const name = textFrom(row, ['name', 'product', 'product name', '英文名称', '英文品名', '产品名称', '产品']);
    const nameZh = textFrom(row, ['name zh', 'chinese name', '中文名称', '中文品名', '品名'], name);
    if (!name && !nameZh) {
      issues.push({ row: index + 2, message: '缺少产品名称，已跳过' });
      return;
    }

    const unitPrice = numberFrom(row, ['unit price', 'price', 'usd price', '单价', '价格', '美元单价']);
    if (unitPrice <= 0) {
      issues.push({ row: index + 2, message: `${nameZh || name} 的单价为空或不大于 0` });
    }

    const tradeBasisInput = textFrom(row, ['trade basis', 'trade term', 'incoterm', '贸易条款', '报价基础'], 'EXW').toUpperCase();
    const tradeBasis = tradeTerms.includes(tradeBasisInput as TradeTerm)
      ? (tradeBasisInput as TradeTerm)
      : 'EXW';
    const englishName = name || nameZh;

    records.push({
      id: `p-import-${slug(`${englishName}-${textFrom(row, ['specification', 'spec', '规格'])}`)}-${index + 1}`,
      category: textFrom(row, ['category', 'type', '品类', '分类'], 'Imported product'),
      name: englishName,
      nameZh: nameZh || englishName,
      localizedNames: localizedNames(row, englishName),
      specification: textFrom(row, ['specification', 'spec', 'size', '规格', '尺寸']),
      material: textFrom(row, ['material', '材质', '材料']),
      surface: textFrom(row, ['surface', 'finish', '表面', '表面处理']),
      unit: textFrom(row, ['unit', '单位'], 'PCS'),
      unitPrice,
      moq: numberFrom(row, ['moq', 'minimum order', '起订量', '最小起订量'], 1),
      weight: textFrom(row, ['weight', '重量']),
      tradeBasis,
      packing: textFrom(row, ['packing', 'package', '包装']),
      source: textFrom(row, ['source', '来源'], file.name),
    });
  });

  return { records, issues, totalRows: rows.length };
}

export async function importInquiry(file: File, products: Product[], defaultOwner = ''): Promise<InquiryImportResult> {
  const rows = await readRows(file);
  const lines: QuoteLine[] = [];
  const issues: InquiryImportResult['issues'] = [];
  const firstRow = rows[0] ?? {};
  const company = textFrom(firstRow, ['company', 'customer', 'customer name', '客户', '客户名称', '公司', '公司名称']);

  rows.forEach((row, index) => {
    const description = textFrom(row, ['description', 'product', 'product name', 'item', '产品', '品名', '产品名称']);
    if (!description) {
      issues.push({ row: index + 2, message: '缺少产品描述，已跳过' });
      return;
    }

    const matchedProduct = products.find((product) =>
      [product.name, product.nameZh].some((name) => normalize(name) === normalize(description)),
    );
    const quantity = numberFrom(row, ['quantity', 'qty', '数量'], 1);
    const unitPrice = numberFrom(row, ['unit price', 'price', '单价', '价格'], matchedProduct?.unitPrice ?? 0);
    if (quantity <= 0) issues.push({ row: index + 2, message: `${description} 的数量不大于 0` });
    if (unitPrice <= 0) issues.push({ row: index + 2, message: `${description} 尚未填写有效单价` });

    lines.push({
      id: `inquiry-${Date.now()}-${index}`,
      productId: matchedProduct?.id,
      description: matchedProduct?.name ?? description,
      descriptionZh: matchedProduct?.nameZh ?? textFrom(row, ['description zh', '中文描述', '中文品名'], description),
      localizedDescriptions: matchedProduct?.localizedNames,
      specification: textFrom(row, ['specification', 'spec', 'size', '规格', '尺寸'], matchedProduct?.specification ?? ''),
      quantity,
      unit: textFrom(row, ['unit', '单位'], matchedProduct?.unit ?? 'PCS'),
      unitPrice,
    });
  });

  const customer = company
    ? {
        company,
        country: textFrom(firstRow, ['country', '国家', '地区'], '未填写'),
        contact: textFrom(firstRow, ['contact', 'contact person', '联系人']),
        email: textFrom(firstRow, ['email', 'e-mail', '邮箱']),
        phone: textFrom(firstRow, ['phone', 'mobile', '电话', '手机']),
        forwarder: textFrom(firstRow, ['forwarder', '货代']),
        address: textFrom(firstRow, ['address', '地址']),
        owner: textFrom(firstRow, ['owner', 'sales', '负责人', '业务员'], defaultOwner),
      }
    : undefined;

  return { customer, lines, issues, totalRows: rows.length };
}

export const importTemplates = {
  customers: '客户名称,国家,联系人,邮箱,电话,货代,地址,负责人\nDEMO Buyer Alpha Ltd.,United Kingdom,Demo Buyer A,buyer-a@example.com,,DEMO forwarder,DEMO delivery address,Demo Sales',
  products: '中文名称,英文名称,品类,规格,单位,单价,MOQ,贸易条款,材质,表面,包装\n7MM 铝蜂窝板,7MM Aluminum Honeycomb Panel,Aluminum honeycomb panel,2440 x 1220 x 7mm,PCS,20,50,EXW,Aluminum,White,Export pallet',
  inquiry: '客户名称,国家,联系人,产品名称,规格,数量,单位,单价\nDEMO Buyer Alpha Ltd.,United Kingdom,Demo Buyer A,Aluminum honeycomb panel,1.22m x 2.44m x 7mm,50,PCS,20',
};

export const downloadCsvTemplate = (name: string, content: string) => {
  const blob = new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
};
