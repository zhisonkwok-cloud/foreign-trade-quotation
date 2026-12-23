import {AppearanceProvider} from './components/AppearanceSettings';
import {normalizeAppearance,documentAppearance} from './utils/appearance';
import { renderPdf, renderExcel } from './utils/renderDocuments';
import { quoteDocument, shipmentDocument } from './utils/documentModel';
import { saveExport } from './utils/exportFiles';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeDollarSign,
  Boxes,
  Building2,
  ClipboardList,
  FileText,
  FolderArchive,
  LayoutDashboard,
  PackageCheck,
  Settings,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { CommandBar } from './components/CommandBar';
import { DashboardView } from './components/DashboardView';
import { LibraryView } from './components/LibraryViews';
import { LegacyQuoteImportDialog, type ConfirmedLegacyQuoteImport } from './components/LegacyQuoteImportDialog';
import { PiPreview } from './components/PiPreview';
import { QuoteEmptyState } from './components/QuoteEmptyState';
import { QuoteWorkbench } from './components/QuoteWorkbench';
import { RuleManagerView } from './components/RuleManagerView';
import { ShippingDocumentsIndex, ShippingDocumentsView } from './components/ShippingDocumentsView';
import { Sidebar } from './components/Sidebar';
import { TrashView } from './components/TrashView';
import { FirstRunProfileDialog } from './components/UserProfileViews';
import {
  customers as seedCustomers,
  defaultPreferences,
  defaultQuoteProfile,
  priceAlerts,
  profileSnapshot,
  products as seedProducts,
  quoteSeed,
} from './data/sampleData';
import type {
  AppPreferences,
  AppView,
  CurrentUserProfile,
  Customer,
  DashboardQuote,
  DocumentTrashItem,
  ImportFeedback,
  NavItem,
  Product,
  ProductCategory,
  Quote,
  QuoteLanguage,
  QuoteLine,
  QuoteProfile,
  QuoteProfileVersion,
  QuoteStatus,
  RuleSet,
  ShippingDocument,
  LegacyWorkbookAnalysis,
} from './types';
import type { BusinessDataPackage, PersonalSettingsPackage } from './utils/dataPackages';
import { importCustomers, importInquiry, importProducts } from './utils/importers';
import { total } from './utils/calculations';
import {
  evaluateQuoteRules,
  hasBlockingRule,
  lineCategoryFromProduct,
  nextProfileVersion,
  normalizeProfileVersions,
  normalizeQuoteLineCategories,
  normalizeQuoteProfileReference,
  normalizeRuleSets,
  publishRuleSet,
  requiresInternalReview,
} from './utils/rules';
import {
  createBudgetQuoteNo,
  createDocumentId,
  createPiFromBudget,
  createShippingDocumentFromPi,
  normalizeQuoteRecord,
} from './utils/documentWorkflow';
import { createUpgradeBackup, loadStoredRecords, saveStoredRecords } from './utils/storage';
import { DesktopStorageError, loadDesktopAppData, queueDesktopAppDataSave, type DesktopAppData } from './utils/desktopStorage';
import { getDesktopInstallStatus, initializeDesktopRuntime, isDesktopRuntime } from './utils/desktopRuntime';
import { createAutomaticDesktopRecoveryPoint, createDesktopRecoveryPoint } from './utils/desktopRecovery';
import { analyzeLegacyQuoteWorkbook, parseLegacyNumber } from './utils/legacyQuoteImporter';
import { quoteTrashItem, shippingTrashItem, trashDocumentCount, trashRestoreError } from './utils/trash';
import { isCurrentUserProfileValid, normalizeCurrentUserProfile } from './utils/userProfile';
import { quoteLineDescriptionPatch } from './utils/quoteLineDescription';
import { resolveQuoteCustomer, synchronizeQuoteCustomer } from './utils/quoteCustomer';
import { openGoogleFinanceUsdCnyReference } from './utils/googleFinanceReference';
import { M3TeamTestView } from './components/M3TeamTestView';
import { m3TeamTestRuntime } from './m3test/runtime';

const navItems: NavItem[] = [
  { id: 'dashboard', label: '工作台', icon: LayoutDashboard },
  { id: 'quotes', label: '报价单', icon: BadgeDollarSign },
  { id: 'products', label: '产品库', icon: Boxes },
  { id: 'customers', label: '客户', icon: Building2 },
  { id: 'templates', label: '公司抬头', icon: FileText },
  { id: 'rules', label: '通用规则', icon: ClipboardList },
  { id: 'approvals', label: '内部复核', icon: ShieldCheck },
  { id: 'shipping', label: '出货单证中心', icon: PackageCheck },
  { id: 'files', label: '文件', icon: FolderArchive },
  { id: 'trash', label: '回收站', icon: Trash2 },
  { id: 'settings', label: '设置', icon: Settings },
];

const CUSTOMER_STORAGE_KEY = 'hyj-quotation-customers-v1';
const PRODUCT_STORAGE_KEY = 'hyj-quotation-products-v1';
const QUOTE_STORAGE_KEY = 'hyj-quotation-current-quote-v1';
const CATEGORY_STORAGE_KEY = 'hyj-quotation-categories-v1';
const PROFILE_STORAGE_KEY = 'hyj-quotation-profiles-v1';
const PROFILE_VERSION_STORAGE_KEY = 'hyj-quotation-profile-versions-v1';
const RULE_SET_STORAGE_KEY = 'hyj-quotation-rule-sets-v1';
const PREFERENCES_STORAGE_KEY = 'hyj-quotation-preferences-v1';
const SHIPPING_STORAGE_KEY = 'hyj-quotation-shipping-documents-v2';
const USER_PROFILE_STORAGE_KEY = 'hyj-quotation-current-user-v1';
const TRASH_STORAGE_KEY = 'hyj-quotation-trash-v1';

const createId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const seedCategories: ProductCategory[] = Array.from(
  new Set(seedProducts.map((product) => product.category)),
).map((name, index) => ({
  id: `category-seed-${index + 1}`,
  name,
  createdAt: '2026-06-30',
}));

const mergeByKey = <T extends { id: string }>(
  current: T[],
  incoming: T[],
  keyOf: (record: T) => string,
) => {
  const records = new Map(current.map((record) => [keyOf(record), record]));
  incoming.forEach((record) => {
    const key = keyOf(record);
    const existing = records.get(key);
    records.set(key, existing ? { ...existing, ...record, id: existing.id } : record);
  });
  return Array.from(records.values());
};

const customerKey = (customer: Customer) =>
  `${(customer.company || customer.contact).trim().toLowerCase()}|${customer.country.trim().toLowerCase()}`;

const productKey = (product: Product) =>
  `${product.name.trim().toLowerCase()}|${product.specification.trim().toLowerCase()}`;

const cloneQuote = (quote: Quote): Quote => ({
  ...quote,
  lines: quote.lines.map((line) => ({ ...line })),
  profileId: quote.profileId || defaultQuoteProfile.id,
  profileSnapshot: quote.profileSnapshot ?? profileSnapshot(defaultQuoteProfile),
});

const lineFromProduct = (product: Product, categories: ProductCategory[]): QuoteLine => {
  const categorySnapshot = lineCategoryFromProduct(product, categories);
  return {
    id: `l-${Date.now()}-${product.id}`,
    productId: product.id,
    categoryId: categorySnapshot.id,
    categorySnapshot,
    description: product.name,
    descriptionZh: product.nameZh,
    localizedDescriptions: product.localizedNames,
    specification: product.specification,
    quantity: product.moq,
    unit: product.unit,
    unitPrice: product.unitPrice,
  };
};

const normalizePreferences = (preferences?: AppPreferences): AppPreferences => ({
  ...defaultPreferences,
  ...preferences,
  appearance: normalizeAppearance(preferences?.appearance),
  paymentTerms: preferences?.paymentTerms?.length
    ? preferences.paymentTerms
    : defaultPreferences.paymentTerms,
  tradeTerms: preferences?.tradeTerms?.length
    ? preferences.tradeTerms
    : defaultPreferences.tradeTerms,
});

function App() {
  if (m3TeamTestRuntime.enabled) {
    return <M3TeamTestView apiBaseUrl={m3TeamTestRuntime.apiBaseUrl} />;
  }
  const desktopRuntime = isDesktopRuntime();
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [quoteRecords, setQuoteRecords] = useState<Quote[]>(() =>
    loadStoredRecords<Quote>(QUOTE_STORAGE_KEY, []).map((item) =>
      normalizeQuoteRecord(cloneQuote(item), item.language ?? 'en', profileSnapshot(defaultQuoteProfile)),
    ),
  );
  const [activeQuoteId, setActiveQuoteId] = useState(() => quoteRecords[0]?.id ?? '');
  const quote = quoteRecords.find((item) => item.id === activeQuoteId) ?? quoteRecords[0];
  const [quoteLanguage, setQuoteLanguage] = useState<QuoteLanguage>('en');
  const [shippingRecords, setShippingRecords] = useState<ShippingDocument[]>(() =>
    loadStoredRecords(SHIPPING_STORAGE_KEY, []),
  );
  const [activeShippingId, setActiveShippingId] = useState('');
  const [search, setSearch] = useState('');
  const [customerRecords, setCustomerRecords] = useState<Customer[]>(() =>
    loadStoredRecords(CUSTOMER_STORAGE_KEY, seedCustomers),
  );
  const [productRecords, setProductRecords] = useState<Product[]>(() =>
    loadStoredRecords(PRODUCT_STORAGE_KEY, seedProducts),
  );
  const [categoryRecords, setCategoryRecords] = useState<ProductCategory[]>(() =>
    loadStoredRecords(CATEGORY_STORAGE_KEY, seedCategories),
  );
  const [profileRecords, setProfileRecords] = useState<QuoteProfile[]>(() =>
    loadStoredRecords(PROFILE_STORAGE_KEY, [defaultQuoteProfile]),
  );
  const [profileVersions, setProfileVersions] = useState<QuoteProfileVersion[]>(() =>
    loadStoredRecords(PROFILE_VERSION_STORAGE_KEY, []),
  );
  const [ruleSets, setRuleSets] = useState<RuleSet[]>(() =>
    normalizeRuleSets(loadStoredRecords(RULE_SET_STORAGE_KEY, []), categoryRecords),
  );
  const [preferences, setPreferences] = useState<AppPreferences>(() =>
    normalizePreferences(loadStoredRecords(PREFERENCES_STORAGE_KEY, [defaultPreferences])[0]),
  );
  const [currentUser, setCurrentUser] = useState<CurrentUserProfile>(() =>
    normalizeCurrentUserProfile(loadStoredRecords<CurrentUserProfile>(USER_PROFILE_STORAGE_KEY, [])[0]),
  );
  const [trashRecords, setTrashRecords] = useState<DocumentTrashItem[]>(() =>
    loadStoredRecords(TRASH_STORAGE_KEY, []),
  );
  const [legacyImportAnalysis, setLegacyImportAnalysis] = useState<LegacyWorkbookAnalysis>();
  const [importFeedback, setImportFeedback] = useState<ImportFeedback>();
  const [desktopStorageReady, setDesktopStorageReady] = useState(!desktopRuntime);
  const [desktopStartupError, setDesktopStartupError] = useState('');
  const [showDmgInstallNotice, setShowDmgInstallNotice] = useState(false);
  const [saveState, setSaveState] = useState<'saving' | 'saved' | 'failed'>(desktopRuntime ? 'saving' : 'saved');
  const [saveError, setSaveError] = useState('');
  const latestDesktopSaveId = useRef(0);
  const documentChainBusyRef = useRef(false);
  const [documentChainSaving, setDocumentChainSaving] = useState(false);

  const setQuote = (updater: Quote | ((current: Quote) => Quote)) => {
    setQuoteRecords((current) => current.map((record) => {
      if (record.id !== activeQuoteId) return record;
      const next = typeof updater === 'function' ? updater(record) : updater;
      return { ...next, updatedAt: new Date().toISOString() };
    }));
  };

  useEffect(() => {
    if (desktopRuntime) return;
    createUpgradeBackup([
      CUSTOMER_STORAGE_KEY,
      PRODUCT_STORAGE_KEY,
      QUOTE_STORAGE_KEY,
      CATEGORY_STORAGE_KEY,
      PROFILE_STORAGE_KEY,
      PROFILE_VERSION_STORAGE_KEY,
      RULE_SET_STORAGE_KEY,
      PREFERENCES_STORAGE_KEY,
      USER_PROFILE_STORAGE_KEY,
      TRASH_STORAGE_KEY,
    ]);
  }, [desktopRuntime]);

  useEffect(() => {
    if (!desktopRuntime) return;
    let active = true;
    void (async () => {
      try {
        await initializeDesktopRuntime();
        const installStatus = await getDesktopInstallStatus().catch(() => ({ runningFromDmg: false }));
        const stored = await loadDesktopAppData();
        if (!active) return;
        setShowDmgInstallNotice(installStatus.runningFromDmg);
        if (stored) {
          const normalizedProfiles = normalizeProfileVersions(
            stored.profiles,
            stored.profileVersions,
            stored.currentUser?.name ?? '本机规则维护',
          );
          const normalizedQuotes = stored.quotes.map((item) => normalizeQuoteLineCategories(
            normalizeQuoteProfileReference(
              normalizeQuoteRecord(cloneQuote(item), item.language ?? stored.quoteLanguage, profileSnapshot(defaultQuoteProfile)),
              normalizedProfiles.profiles,
            ),
            stored.products,
            stored.categories,
          ));
          setCustomerRecords(stored.customers);
          setProductRecords(stored.products);
          setCategoryRecords(stored.categories);
          setProfileRecords(normalizedProfiles.profiles);
          setProfileVersions(normalizedProfiles.profileVersions);
          setRuleSets(normalizeRuleSets(stored.ruleSets, stored.categories, stored.currentUser?.name));
          setPreferences(normalizePreferences(stored.preferences));
          setCurrentUser(normalizeCurrentUserProfile(stored.currentUser));
          setQuoteRecords(normalizedQuotes);
          setShippingRecords(stored.shippingDocuments);
          setTrashRecords(stored.trash);
          setActiveQuoteId(normalizedQuotes[0]?.id ?? '');
          setQuoteLanguage(stored.quoteLanguage);
          void createAutomaticDesktopRecoveryPoint({
            ...stored,
            quotes: normalizedQuotes,
          }).catch(() => undefined);
        }
        setSaveError('');
        setSaveState('saved');
        setDesktopStorageReady(true);
      } catch (error) {
        if (!active) return;
        const message = error instanceof DesktopStorageError ? error.message : '桌面数据存储无法启动，原有数据未被覆盖。';
        setDesktopStartupError(message);
        setSaveError(message);
        setSaveState('failed');
      }
    })();
    return () => { active = false; };
  }, [desktopRuntime]);

  useEffect(() => {
    if (desktopRuntime || !desktopStorageReady) return;
    const allSaved = [
      saveStoredRecords(CUSTOMER_STORAGE_KEY, customerRecords),
      saveStoredRecords(PRODUCT_STORAGE_KEY, productRecords),
      saveStoredRecords(QUOTE_STORAGE_KEY, quoteRecords),
      saveStoredRecords(SHIPPING_STORAGE_KEY, shippingRecords),
      saveStoredRecords(CATEGORY_STORAGE_KEY, categoryRecords),
      saveStoredRecords(PROFILE_STORAGE_KEY, profileRecords),
      saveStoredRecords(PROFILE_VERSION_STORAGE_KEY, profileVersions),
      saveStoredRecords(RULE_SET_STORAGE_KEY, ruleSets),
      saveStoredRecords(PREFERENCES_STORAGE_KEY, [preferences]),
      saveStoredRecords(USER_PROFILE_STORAGE_KEY, isCurrentUserProfileValid(currentUser) ? [currentUser] : []),
      saveStoredRecords(TRASH_STORAGE_KEY, trashRecords),
    ].every(Boolean);
    setSaveError(allSaved ? '' : '浏览器本机存储空间不足或不可用。');
    setSaveState(allSaved ? 'saved' : 'failed');
  }, [categoryRecords, currentUser, customerRecords, desktopRuntime, desktopStorageReady, preferences, productRecords, profileRecords, profileVersions, quoteRecords, ruleSets, shippingRecords, trashRecords]);

  useEffect(() => {
    if (!desktopRuntime || !desktopStorageReady) return;
    const snapshot: DesktopAppData = {
      customers: customerRecords,
      products: productRecords,
      categories: categoryRecords,
      quotes: quoteRecords,
      profiles: profileRecords,
      profileVersions,
      ruleSets,
      preferences,
      currentUser,
      quoteLanguage,
      shippingDocuments: shippingRecords,
      trash: trashRecords,
    };
    const saveId = latestDesktopSaveId.current + 1;
    latestDesktopSaveId.current = saveId;
    setSaveError('');
    setSaveState('saving');
    void queueDesktopAppDataSave(snapshot).then(() => {
      if (latestDesktopSaveId.current === saveId) {
        setSaveError('');
        setSaveState('saved');
        void createAutomaticDesktopRecoveryPoint(snapshot).catch(() => undefined);
      }
    }).catch((error) => {
      if (latestDesktopSaveId.current === saveId) {
        setSaveError(error instanceof DesktopStorageError ? error.message : '本机数据库没有完成本次保存。');
        setSaveState('failed');
      }
    });
  }, [categoryRecords, currentUser, customerRecords, desktopRuntime, desktopStorageReady, preferences, productRecords, profileRecords, profileVersions, quoteLanguage, quoteRecords, ruleSets, shippingRecords, trashRecords]);

  useEffect(() => {
    setQuoteRecords((current) => {
      let repaired = false;
      const next = current.map((record) => {
        const synchronized = synchronizeQuoteCustomer(
          record,
          customerRecords,
          customerRecords[0] ?? seedCustomers[0],
        );
        if (synchronized !== record) repaired = true;
        return synchronized;
      });
      return repaired ? next : current;
    });
  }, [customerRecords]);

  useEffect(() => {
    const normalizedProfiles = normalizeProfileVersions(profileRecords, profileVersions, currentUser.name);
    const profilesChanged = normalizedProfiles.profiles.some((profile, index) =>
      profile.version !== profileRecords[index]?.version || profile.versionUpdatedAt !== profileRecords[index]?.versionUpdatedAt,
    );
    if (profilesChanged) setProfileRecords(normalizedProfiles.profiles);
    if (normalizedProfiles.profileVersions.length !== profileVersions.length) {
      setProfileVersions(normalizedProfiles.profileVersions);
    }
  }, [currentUser.name, profileRecords, profileVersions]);

  useEffect(() => {
    setQuoteRecords((current) => {
      const next = current.map((record) => normalizeQuoteLineCategories(
        normalizeQuoteProfileReference(record, profileRecords),
        productRecords,
        categoryRecords,
      ));
      return next.some((record, index) => record !== current[index]) ? next : current;
    });
  }, [categoryRecords, productRecords, profileRecords]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [activeView]);

  useEffect(() => {
    setQuoteLanguage((current) => current || preferences.defaultLanguage);
  }, [preferences.defaultLanguage]);

  useEffect(() => {
    setQuoteLanguage(quote?.language ?? preferences.defaultLanguage);
  }, [activeQuoteId, preferences.defaultLanguage, quote?.language]);

  const selectedCustomer = useMemo(
    () => resolveQuoteCustomer(
      quote,
      customerRecords,
      customerRecords[0] ?? seedCustomers[0],
    ),
    [customerRecords, quote?.customerId, quote?.customerSnapshot],
  );

  const liveRuleEvaluation = useMemo(
    () => quote ? evaluateQuoteRules(quote, ruleSets, categoryRecords, 'submit') : undefined,
    [categoryRecords, quote, ruleSets],
  );

  const displayedRuleEvaluation = quote?.submittedAt
    ? quote.ruleEvaluationSnapshot
    : liveRuleEvaluation;

  const dashboardQuoteRecords = useMemo<DashboardQuote[]>(() =>
    [...quoteRecords]
      .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
      .map((record) => {
        const customer = resolveQuoteCustomer(
          record,
          customerRecords,
          customerRecords[0] ?? seedCustomers[0],
        );
        const source = quoteRecords.find((item) => item.id === record.sourceQuoteId);
        return {
          id: record.id,
          quoteNo: record.quoteNo,
          customerId: record.customerId,
          customer: customer.company || customer.contact,
          country: customer.country,
          total: total(record),
          currency: record.profileSnapshot.currency === 'EUR' ? 'EUR' : 'USD',
          status: record.status,
          owner: record.owner,
          updatedAt: record.id === activeQuoteId ? '刚刚' : new Date(record.updatedAt ?? Date.now()).toLocaleDateString('zh-CN'),
          type: record.type,
          language: record.language ?? 'en',
          sourceQuoteNo: source?.quoteNo,
          confirmed: Boolean(record.confirmedAt),
        };
      }),
  [activeQuoteId, customerRecords, quoteRecords]);

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return productRecords;
    return productRecords.filter((product) =>
      [product.name, product.nameZh, product.category, product.specification, product.source]
        .concat(Object.values(product.localizedNames))
        .join(' ')
        .toLowerCase()
        .includes(term),
    );
  }, [productRecords, search]);

  const filteredCustomers = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return customerRecords;
    return customerRecords.filter((customer) =>
      [customer.company, customer.country, customer.contact, customer.owner]
        .join(' ')
        .toLowerCase()
        .includes(term),
    );
  }, [customerRecords, search]);

  const defaultProfile = profileRecords.find((profile) => profile.id === preferences.defaultProfileId)
    ?? profileRecords.find((profile) => profile.isDefault)
    ?? profileRecords[0]
    ?? defaultQuoteProfile;

  const snapshotForCurrentUser = (profile: QuoteProfile, currency?: string) => ({
    ...profileSnapshot({ ...profile, version: profile.version ?? 1 }),
    contactName: currentUser.name,
    email: currentUser.email,
    phone: currentUser.phoneOrWhatsApp,
    currency: currency?.trim().toUpperCase() || profile.currency,
  });

  const newDraftQuote = (
    customer: Customer = customerRecords[0] ?? seedCustomers[0],
    lines: QuoteLine[] = [],
    overrides: Partial<Quote> = {},
  ): Quote => {
    const now = new Date();
    const validUntil = new Date(now);
    validUntil.setDate(validUntil.getDate() + 15);
    return {
      ...cloneQuote(quoteSeed),
      id: createDocumentId('quote'),
      quoteNo: createBudgetQuoteNo(),
      piNo: '',
      customerId: customer.id,
      customerSnapshot: { ...customer },
      owner: currentUser.name,
      type: 'Budget Quote',
      status: 'Draft',
      tradeTerm: preferences.tradeTerms[0] ?? '',
      paymentTerm: preferences.paymentTerms[0] ?? '',
      validUntil: validUntil.toISOString().slice(0, 10),
      lines,
      freight: 0,
      discount: 0,
      productionLeadTime: '',
      quotationCondition: '',
      remark: '',
      profileId: defaultProfile.id,
      profileVersion: defaultProfile.version ?? 1,
      profileSnapshot: snapshotForCurrentUser(defaultProfile),
      language: preferences.defaultLanguage,
      sourceQuoteId: undefined,
      confirmedAt: undefined,
      confirmedBy: undefined,
      confirmationHistory: [],
      submittedAt: undefined,
      submittedBy: undefined,
      submissionHistory: [],
      shippingDocumentId: undefined,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      ...overrides,
    };
  };

  const patchQuote = (patch: Partial<Quote>) => {
    if (!quote) return;
    if (quote.type === 'Proforma Invoice' && quote.confirmedAt) {
      setImportFeedback({ tone: 'warning', title: 'PI 已确认', detail: '请先选择“重新编辑”解除当前确认后再修改内容。' });
      return;
    }
    const contentChanged = Object.keys(patch).some((key) => !['status', 'shippingDocumentId'].includes(key));
    if (contentChanged && quote.submittedAt) {
      setImportFeedback({
        tone: 'warning',
        title: '报价内容已修改',
        detail: '当前报价已恢复为草稿，请核对后重新确认并提交。',
      });
    }
    setQuote((current) => {
      const next = synchronizeQuoteCustomer({
        ...current,
        ...patch,
      }, customerRecords, selectedCustomer);
      const withRulesCleared = contentChanged ? { ...next, ruleEvaluationSnapshot: undefined } : next;
      return contentChanged && current.submittedAt
        ? { ...withRulesCleared, status: 'Draft', submittedAt: undefined, submittedBy: undefined }
        : withRulesCleared;
    });
  };

  const saveAtomicSnapshot = async (nextQuotes: Quote[], nextShipping: ShippingDocument[]) => {
    const snapshot: DesktopAppData = {
      customers: customerRecords,
      products: productRecords,
      categories: categoryRecords,
      quotes: nextQuotes,
      profiles: profileRecords,
      profileVersions,
      ruleSets,
      preferences,
      currentUser,
      quoteLanguage,
      shippingDocuments: nextShipping,
      trash: trashRecords,
    };
    setSaveError('');
    setSaveState('saving');
    if (desktopRuntime) {
      // 让正在完成的旧自动保存失去更新保存状态的资格；新快照仍按既有队列排在其后。
      latestDesktopSaveId.current += 1;
      await queueDesktopAppDataSave(snapshot);
      return;
    }
    // localStorage 没有跨 key 事务。单据链只改这两个 key：任一写入失败即同步恢复旧值。
    const previousQuotes = window.localStorage.getItem(QUOTE_STORAGE_KEY);
    const previousShipping = window.localStorage.getItem(SHIPPING_STORAGE_KEY);
    const restore = (key: string, value: string | null) => {
      try {
        if (value === null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    };
    const saved = saveStoredRecords(QUOTE_STORAGE_KEY, nextQuotes)
      && saveStoredRecords(SHIPPING_STORAGE_KEY, nextShipping);
    if (!saved) {
      const restored = restore(QUOTE_STORAGE_KEY, previousQuotes)
        && restore(SHIPPING_STORAGE_KEY, previousShipping);
      throw new Error(restored
        ? '浏览器本机存储未完成单据链保存，已恢复确认前的数据。'
        : '浏览器本机存储未完成单据链保存，且自动恢复失败。请不要关闭页面并立即导出完整数据包。');
    }
  };

  const createCustomer = (input: Omit<Customer, 'id'>) => {
    const duplicate = customerRecords.find(
      (customer) => customerKey(customer) === customerKey({ ...input, id: 'candidate' }),
    );
    if (duplicate) return duplicate;
    const customer: Customer = { ...input, id: createId('customer') };
    setCustomerRecords((current) => [...current, customer]);
    return customer;
  };

  const createProduct = (input: Omit<Product, 'id'>) => {
    const product: Product = { ...input, id: createId('product') };
    setProductRecords((current) => [...current, product]);
    if (!categoryRecords.some((category) => category.name === product.category)) {
      setCategoryRecords((current) => [
        ...current,
        { id: createId('category'), name: product.category, createdAt: new Date().toISOString() },
      ]);
    }
    return product;
  };

  const deleteCustomer = (customerId: string) => {
    if (customerRecords.length <= 1 || quote?.customerId === customerId) return;
    setCustomerRecords((current) => current.filter((customer) => customer.id !== customerId));
  };

  const deleteProduct = (productId: string) => {
    setProductRecords((current) => current.filter((product) => product.id !== productId));
  };

  const addCategory = (name: string) => {
    const normalized = name.trim();
    const existing = categoryRecords.find(
      (category) => category.name.toLowerCase() === normalized.toLowerCase(),
    );
    if (existing || !normalized) return existing;
    const category: ProductCategory = {
      id: createId('category'),
      name: normalized,
      createdAt: new Date().toISOString(),
    };
    setCategoryRecords((current) => [...current, category]);
    return category;
  };

  const renameCategory = (categoryId: string, name: string) => {
    const currentCategory = categoryRecords.find((category) => category.id === categoryId);
    const normalized = name.trim();
    const duplicate = categoryRecords.some((category) =>
      category.id !== categoryId && category.name.trim().toLowerCase() === normalized.toLowerCase(),
    );
    if (!currentCategory || !normalized || duplicate) return;
    setCategoryRecords((current) => current.map((category) =>
      category.id === categoryId ? { ...category, name: normalized } : category,
    ));
    setProductRecords((current) => current.map((product) =>
      product.category === currentCategory.name ? { ...product, category: normalized } : product,
    ));
  };

  const deleteCategory = (categoryId: string, targetCategoryId?: string) => {
    const currentCategory = categoryRecords.find((category) => category.id === categoryId);
    const targetCategory = categoryRecords.find((category) => category.id === targetCategoryId);
    if (!currentCategory) return;
    const used = productRecords.some((product) => product.category === currentCategory.name);
    if (used && !targetCategory) return;
    if (targetCategory) {
      setProductRecords((current) => current.map((product) =>
        product.category === currentCategory.name
          ? { ...product, category: targetCategory.name }
          : product,
      ));
    }
    setCategoryRecords((current) => current.filter((category) => category.id !== categoryId));
  };

  const saveProfile = (profile: QuoteProfile) => {
    const previous = profileRecords.find((item) => item.id === profile.id);
    const now = new Date().toISOString();
    const normalizedProfile = previous?.isDefault && !profile.isDefault
      ? { ...profile, isDefault: true, version: (previous.version ?? 0) + 1, versionUpdatedAt: now }
      : { ...profile, version: (previous?.version ?? 0) + 1, versionUpdatedAt: now };
    setProfileRecords((current) => {
      const exists = current.some((item) => item.id === normalizedProfile.id);
      const next = exists
        ? current.map((item) => item.id === normalizedProfile.id ? normalizedProfile : item)
        : [...current, normalizedProfile];
      return normalizedProfile.isDefault
        ? next.map((item) => ({ ...item, isDefault: item.id === normalizedProfile.id }))
        : next;
    });
    if (normalizedProfile.isDefault) {
      setPreferences((current) => ({ ...current, defaultProfileId: normalizedProfile.id }));
    }
    setProfileVersions((current) => [...current, nextProfileVersion(normalizedProfile, currentUser.name, now)]);
  };

  const deleteProfile = (profileId: string) => {
    if (profileRecords.length <= 1) return;
    const remaining = profileRecords.filter((profile) => profile.id !== profileId);
    const fallback = remaining.find((profile) => profile.isDefault) ?? remaining[0];
    setProfileRecords(remaining.map((profile) => ({
      ...profile,
      isDefault: profile.id === fallback.id,
    })));
    setPreferences((current) => ({ ...current, defaultProfileId: fallback.id }));
  };

  const setDefaultProfile = (profileId: string) => {
    setProfileRecords((current) => current.map((profile) => ({
      ...profile,
      isDefault: profile.id === profileId,
    })));
    setPreferences((current) => ({ ...current, defaultProfileId: profileId }));
  };

  const importProfile = (profile: QuoteProfile, overwrite: boolean) => {
    const existing = profileRecords.find(
      (item) => item.name.trim().toLowerCase() === profile.name.trim().toLowerCase(),
    );
    const now = new Date().toISOString();
    const imported = existing
      ? { ...profile, id: overwrite ? existing.id : createId('profile'), name: overwrite ? profile.name : `${profile.name}（导入副本）`, isDefault: overwrite ? existing.isDefault : false, version: overwrite ? (existing.version ?? 0) + 1 : 1, versionUpdatedAt: now }
      : { ...profile, id: createId('profile'), isDefault: false, version: 1, versionUpdatedAt: now };
    if (existing && overwrite) {
      setProfileRecords((current) => current.map((item) => item.id === existing.id ? imported : item));
    } else {
      setProfileRecords((current) => [...current, imported]);
    }
    setProfileVersions((current) => [...current, nextProfileVersion(imported, currentUser.name, now)]);
  };

  const applyPersonalSettings = (data: PersonalSettingsPackage, overwrite: boolean) => {
    const profileIdMap = new Map<string, string>();
    const nextProfiles = [...profileRecords];
    const now = new Date().toISOString();
    data.profiles.forEach((incoming) => {
      const index = nextProfiles.findIndex((item) => item.name.trim().toLowerCase() === incoming.name.trim().toLowerCase());
      if (index >= 0) {
        const targetId = nextProfiles[index].id;
        profileIdMap.set(incoming.id, targetId);
        if (overwrite) nextProfiles[index] = {
          ...incoming,
          id: targetId,
          isDefault: false,
          version: (nextProfiles[index].version ?? 0) + 1,
          versionUpdatedAt: now,
        };
      } else {
        const targetId = createId('profile');
        profileIdMap.set(incoming.id, targetId);
        nextProfiles.push({ ...incoming, id: targetId, isDefault: false, version: 1, versionUpdatedAt: now });
      }
    });
    const requestedDefault = profileIdMap.get(data.preferences.defaultProfileId);
    const defaultId = requestedDefault ?? preferences.defaultProfileId ?? nextProfiles[0]?.id;
    const importedProfiles = nextProfiles.map((profile) => ({ ...profile, isDefault: profile.id === defaultId }));
    const normalizedProfiles = normalizeProfileVersions(importedProfiles, profileVersions, currentUser.name);
    setProfileRecords(normalizedProfiles.profiles);
    setProfileVersions(normalizedProfiles.profileVersions);
    setCategoryRecords((current) => {
      const next = [...current];
      data.categories.forEach((incoming) => {
        const index = next.findIndex((item) => item.name.trim().toLowerCase() === incoming.name.trim().toLowerCase());
        if (index >= 0) {
          if (overwrite) next[index] = { ...incoming, id: next[index].id };
        } else {
          next.push({ ...incoming, id: createId('category') });
        }
      });
      return next;
    });
    const importedDefaultProfileId = profileIdMap.get(data.preferences.defaultProfileId)
      ?? preferences.defaultProfileId;
    setPreferences((current) => ({
      ...current,
      ...data.preferences,
      defaultProfileId: importedDefaultProfileId,
      paymentTerms: Array.from(new Set([...current.paymentTerms, ...data.preferences.paymentTerms])),
      tradeTerms: Array.from(new Set([...current.tradeTerms, ...data.preferences.tradeTerms])),
    }));
    if (data.currentUser && isCurrentUserProfileValid(data.currentUser)) {
      setCurrentUser(normalizeCurrentUserProfile(data.currentUser));
    }
  };

  const restoreBusinessData = async (data: BusinessDataPackage) => {
    if (desktopRuntime && desktopStorageReady) {
      await createDesktopRecoveryPoint({
        customers: customerRecords,
        products: productRecords,
        categories: categoryRecords,
        quotes: quoteRecords,
        profiles: profileRecords,
        profileVersions,
        ruleSets,
        preferences,
        currentUser,
        quoteLanguage,
        shippingDocuments: shippingRecords,
        trash: trashRecords,
      }, 'before-data-restore');
    }
    const restoredCustomers = data.customers.length ? data.customers : seedCustomers;
    const restoredProfileState = normalizeProfileVersions(
      data.profiles.length ? data.profiles : [defaultQuoteProfile],
      data.profileVersions,
      currentUser.name,
    );
    const restoredProfiles = restoredProfileState.profiles;
    const fallbackProfile = restoredProfiles.find((profile) => profile.isDefault)
      ?? restoredProfiles[0]
      ?? defaultQuoteProfile;
    const restoredQuotes = data.quotes.map((item) => {
      const restoredQuote = normalizeQuoteRecord(
        cloneQuote(item),
        item.language ?? data.quoteLanguage,
        profileSnapshot(fallbackProfile),
      );
      const customerExists = restoredCustomers.some((customer) => customer.id === restoredQuote.customerId);
      const profileExists = restoredProfiles.some((profile) => profile.id === restoredQuote.profileId);
      const customer = restoredCustomers.find((entry) => entry.id === restoredQuote.customerId)
        ?? restoredCustomers[0]
        ?? seedCustomers[0];
      return normalizeQuoteLineCategories(normalizeQuoteProfileReference(synchronizeQuoteCustomer({
        ...restoredQuote,
        customerId: customerExists ? restoredQuote.customerId : customer.id,
        profileId: profileExists ? restoredQuote.profileId : fallbackProfile.id,
        profileSnapshot: profileExists ? restoredQuote.profileSnapshot : profileSnapshot(fallbackProfile),
      }, restoredCustomers, customer), restoredProfiles), data.products, data.categories);
    });

    const restoredUser = data.currentUser && isCurrentUserProfileValid(data.currentUser)
      ? normalizeCurrentUserProfile(data.currentUser) : currentUser;
    if (desktopRuntime) {
      await queueDesktopAppDataSave({customers:restoredCustomers,products:data.products,categories:data.categories,
        quotes:restoredQuotes,profiles:restoredProfiles,profileVersions:restoredProfileState.profileVersions,
        ruleSets:normalizeRuleSets(data.ruleSets,data.categories,restoredUser.name),preferences:normalizePreferences(data.preferences),
        currentUser:restoredUser,quoteLanguage:data.quoteLanguage,shippingDocuments:data.shippingDocuments ?? [],trash:data.trash ?? []});
    }
    setCurrentUser(restoredUser);
    setCustomerRecords(restoredCustomers);
    setProductRecords(data.products);
    setCategoryRecords(data.categories);
    setProfileRecords(restoredProfiles);
    setProfileVersions(restoredProfileState.profileVersions);
    setRuleSets(normalizeRuleSets(data.ruleSets, data.categories, currentUser.name));
    setPreferences(normalizePreferences(data.preferences));
    setQuoteRecords(restoredQuotes);
    setActiveQuoteId(restoredQuotes[0]?.id ?? '');
    setShippingRecords(data.shippingDocuments ?? []);
    setActiveShippingId(data.shippingDocuments?.[0]?.id ?? '');
    setTrashRecords(data.trash ?? []);
    setQuoteLanguage(data.quoteLanguage);
    setImportFeedback({
      tone: 'success',
      title: '完整数据已恢复',
      detail: `已恢复 ${restoredCustomers.length} 个客户、${data.products.length} 个产品、${restoredQuotes.length} 份报价、${data.shippingDocuments?.length ?? 0} 组出货文件和 ${data.trash?.length ?? 0} 组回收站记录。`,
    });
  };

  const applyQuoteProfile = (profileId: string) => {
    const profile = profileRecords.find((item) => item.id === profileId);
    if (!profile || !quote) return;
    patchQuote({ profileId, profileVersion: profile.version, profileSnapshot: snapshotForCurrentUser(profile) });
  };

  const saveRuleDraft = (nextRuleSet: RuleSet) => {
    setRuleSets((current) => current.map((item) =>
      item.id === nextRuleSet.id ? nextRuleSet : item,
    ));
  };

  const createRuleDraft = (draft: RuleSet) => {
    const now = new Date().toISOString();
    const version = Math.max(0, ...ruleSets.map((item) => item.version)) + 1;
    const nextRuleSet = {
      ...draft,
      version,
      status: 'draft' as const,
      createdAt: draft.createdAt || now,
      createdBy: draft.createdBy || currentUser.name,
      updatedAt: now,
      updatedBy: currentUser.name,
    };
    setRuleSets((current) => [...current, nextRuleSet]);
    return nextRuleSet;
  };

  const publishLocalRuleSet = (id: string, reason: string) => {
    setRuleSets((current) => publishRuleSet(current, id, currentUser.name, reason));
  };

  const changeView = (view: AppView) => {
    setActiveView(view);
    if (view === 'shipping') setActiveShippingId('');
    setSearch('');
    setImportFeedback(undefined);
  };

  const addProduct = (productId: string) => {
    const product = productRecords.find((item) => item.id === productId);
    if (!product) return;
    if (!quote) {
      const next = newDraftQuote(undefined, [lineFromProduct(product, categoryRecords)]);
      setQuoteRecords([next]);
      setActiveQuoteId(next.id ?? '');
      setActiveView('quotes');
      return;
    }
    if (quote.type === 'Proforma Invoice' && quote.confirmedAt) return;
    if (quote.submittedAt) {
      setImportFeedback({ tone: 'warning', title: '报价内容已修改', detail: '当前报价已恢复为草稿，请核对后重新确认并提交。' });
    }
    setQuote((current) => ({
      ...current,
      lines: [...current.lines, lineFromProduct(product, categoryRecords)],
      status: 'Draft',
      submittedAt: undefined,
      submittedBy: undefined,
      ruleEvaluationSnapshot: undefined,
    }));
  };

  const addCustomLine = () => {
    if (!quote) return;
    if (quote.type === 'Proforma Invoice' && quote.confirmedAt) return;
    if (quote.submittedAt) {
      setImportFeedback({ tone: 'warning', title: '报价内容已修改', detail: '当前报价已恢复为草稿，请核对后重新确认并提交。' });
    }
    setQuote((current) => ({
      ...current,
      lines: [
        ...current.lines,
        {
          id: `custom-${Date.now()}`,
          categorySnapshot: { name: '自定义项目', state: 'unknown' },
          description: 'Custom item',
          descriptionZh: '定制项目',
          localizedDescriptions: {
            en: 'Custom item',
            es: 'Articulo personalizado',
            fr: 'Article personnalise',
            ar: 'بند مخصص',
          },
          specification: 'Customization',
          quantity: 1,
          unit: 'PCS',
          unitPrice: 0,
        },
      ],
      status: 'Draft',
      submittedAt: undefined,
      submittedBy: undefined,
      ruleEvaluationSnapshot: undefined,
    }));
  };

  const updateLine = (lineId: string, patch: Partial<QuoteLine>) => {
    if (!quote) return;
    if (quote.type === 'Proforma Invoice' && quote.confirmedAt) return;
    if (quote.submittedAt) {
      setImportFeedback({ tone: 'warning', title: '报价内容已修改', detail: '当前报价已恢复为草稿，请核对后重新确认并提交。' });
    }
    const nextPatch = patch.description === undefined
      ? patch
      : { ...patch, ...quoteLineDescriptionPatch(patch.description) };
    setQuote((current) => ({
      ...current,
      lines: current.lines.map((line) => (line.id === lineId ? { ...line, ...nextPatch } : line)),
      status: 'Draft',
      submittedAt: undefined,
      submittedBy: undefined,
      ruleEvaluationSnapshot: undefined,
    }));
  };

  const moveLine = (lineId: string, direction: 'up' | 'down') => {
    if (!quote) return;
    if (quote.type === 'Proforma Invoice' && quote.confirmedAt) return;
    const currentIndex = quote.lines.findIndex((line) => line.id === lineId);
    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= quote.lines.length) return;
    if (quote.submittedAt) {
      setImportFeedback({ tone: 'warning', title: '报价内容已修改', detail: '当前报价已恢复为草稿，请核对后重新确认并提交。' });
    }
    setQuote((current) => {
      const lineIndex = current.lines.findIndex((line) => line.id === lineId);
      const nextIndex = direction === 'up' ? lineIndex - 1 : lineIndex + 1;
      if (lineIndex < 0 || nextIndex < 0 || nextIndex >= current.lines.length) return current;
      const lines = [...current.lines];
      [lines[lineIndex], lines[nextIndex]] = [lines[nextIndex], lines[lineIndex]];
      return {
        ...current,
        lines,
        status: 'Draft',
        submittedAt: undefined,
        submittedBy: undefined,
        ruleEvaluationSnapshot: undefined,
      };
    });
  };

  const removeLine = (lineId: string) => {
    if (!quote) return;
    if (quote.type === 'Proforma Invoice' && quote.confirmedAt) return;
    if (quote.submittedAt) {
      setImportFeedback({ tone: 'warning', title: '报价内容已修改', detail: '当前报价已恢复为草稿，请核对后重新确认并提交。' });
    }
    setQuote((current) => ({
      ...current,
      lines: current.lines.filter((line) => line.id !== lineId),
      status: 'Draft',
      submittedAt: undefined,
      submittedBy: undefined,
      ruleEvaluationSnapshot: undefined,
    }));
  };

  const startNewQuote = () => {
    const nextQuote = newDraftQuote();
    setQuoteRecords((current) => [nextQuote, ...current]);
    setActiveQuoteId(nextQuote.id ?? '');
    setQuoteLanguage(preferences.defaultLanguage);
    setImportFeedback(undefined);
    setActiveView('quotes');
  };

  const handleImportCustomers = async (file: File) => {
    try {
      const result = await importCustomers(file, currentUser.name);
      setCustomerRecords((current) => mergeByKey(current, result.records, customerKey));
      setImportFeedback({
        tone: result.records.length ? (result.issues.length ? 'warning' : 'success') : 'error',
        title: result.records.length ? `已导入 ${result.records.length} 个客户` : '没有可导入的客户',
        detail: result.issues.length
          ? `${result.issues.length} 行需要检查：${result.issues.slice(0, 2).map((issue) => `第 ${issue.row} 行 ${issue.message}`).join('；')}`
          : `已读取 ${result.totalRows} 行，客户现在可在报价第一步中选择。`,
      });
    } catch (error) {
      setImportFeedback({
        tone: 'error',
        title: '客户导入失败',
        detail: error instanceof Error ? error.message : '无法解析这个文件，请使用下载的模板重试。',
      });
    }
  };

  const handleImportProducts = async (file: File) => {
    try {
      const result = await importProducts(file);
      setProductRecords((current) => mergeByKey(current, result.records, productKey));
      setCategoryRecords((current) => {
        const known = new Set(current.map((category) => category.name.trim().toLowerCase()));
        const additions = Array.from(new Set(result.records.map((product) => product.category)))
          .filter((name) => !known.has(name.trim().toLowerCase()))
          .map((name) => ({ id: createId('category'), name, createdAt: new Date().toISOString() }));
        return [...current, ...additions];
      });
      setImportFeedback({
        tone: result.records.length ? (result.issues.length ? 'warning' : 'success') : 'error',
        title: result.records.length ? `已导入 ${result.records.length} 个产品` : '没有可导入的产品',
        detail: result.issues.length
          ? `${result.issues.length} 项需要检查：${result.issues.slice(0, 2).map((issue) => `第 ${issue.row} 行 ${issue.message}`).join('；')}`
          : `已读取 ${result.totalRows} 行，产品现在可直接加入报价。`,
      });
    } catch (error) {
      setImportFeedback({
        tone: 'error',
        title: '产品导入失败',
        detail: error instanceof Error ? error.message : '无法解析这个文件，请使用下载的模板重试。',
      });
    }
  };

  const handleImportInquiry = async (file: File) => {
    try {
      const result = await importInquiry(file, productRecords, currentUser.name);
      if (!result.lines.length) {
        setImportFeedback({
          tone: 'error',
          title: '询价文件没有可用明细',
          detail: result.issues[0]?.message ?? '请使用下载的询价模板并填写产品名称。',
        });
        return;
      }

      let customerId = quote?.customerId ?? customerRecords[0]?.id ?? seedCustomers[0].id;
      if (result.customer) {
        const importedCustomer: Customer = {
          ...result.customer,
          id: `c-inquiry-${Date.now()}`,
        };
        const existing = customerRecords.find(
          (customer) => customerKey(customer) === customerKey(importedCustomer),
        );
        customerId = existing?.id ?? importedCustomer.id;
        if (!existing) setCustomerRecords((current) => [...current, importedCustomer]);
      }

      const inquiryCustomer = customerRecords.find((entry) => entry.id === customerId)
        ?? (result.customer ? { ...result.customer, id: customerId } : selectedCustomer);
      const nextQuote = newDraftQuote(inquiryCustomer, result.lines, {
        owner: currentUser.name,
        customerId,
        customerSnapshot: { ...inquiryCustomer },
      });
      setQuoteRecords((current) => [nextQuote, ...current]);
      setActiveQuoteId(nextQuote.id ?? '');
      setImportFeedback({
        tone: result.issues.length ? 'warning' : 'success',
        title: `已从询价生成 ${result.lines.length} 条报价明细`,
        detail: result.issues.length
          ? `${result.issues.length} 项需要在报价第二步确认。`
          : '客户与产品信息已带入，请按步骤确认后提交。',
      });
      setActiveView('quotes');
    } catch (error) {
      setImportFeedback({
        tone: 'error',
        title: '询价导入失败',
        detail: error instanceof Error ? error.message : '无法解析这个文件，请使用下载的模板重试。',
      });
    }
  };

  const handleImportLegacyQuote = async (file: File) => {
    try {
      setImportFeedback({ tone: 'success', title: '正在读取旧报价', detail: 'Excel 只在当前电脑中解析。' });
      setLegacyImportAnalysis(await analyzeLegacyQuoteWorkbook(file));
      setImportFeedback(undefined);
    } catch (error) {
      setImportFeedback({
        tone: 'error',
        title: '旧报价读取失败',
        detail: error instanceof Error ? error.message : '无法解析这个 Excel 文件。',
      });
    }
  };

  const confirmLegacyQuoteImport = (result: ConfirmedLegacyQuoteImport) => {
    const importedCustomer: Customer = {
      id: createId('legacy-customer'),
      company: result.buyer.company.trim() || result.buyer.contact.trim(),
      country: result.buyer.country.trim(),
      contact: result.buyer.contact.trim(),
      email: result.buyer.email.trim(),
      phone: result.buyer.phone.trim(),
      forwarder: '',
      address: result.buyer.address.trim(),
      owner: currentUser.name,
    };
    const existingCustomer = customerRecords.find((customer) => customerKey(customer) === customerKey(importedCustomer));
    const customer = existingCustomer ?? importedCustomer;
    const lines: QuoteLine[] = result.products.map((product, index) => ({
      id: `legacy-line-${Date.now()}-${index}`,
      description: product.description.trim(),
      descriptionZh: product.description.trim(),
      specification: product.specification.trim(),
      quantity: parseLegacyNumber(product.quantity),
      unit: product.unit.trim() || 'PCS',
      unitPrice: parseLegacyNumber(product.unitPrice),
    }));
    const freight = parseLegacyNumber(result.terms.freight);
    const discount = parseLegacyNumber(result.terms.discount);
    const nextQuote = newDraftQuote(customer, lines, {
      tradeTerm: result.terms.tradeTerm.trim(),
      paymentTerm: result.terms.paymentTerm.trim(),
      validUntil: result.terms.validUntil,
      freight: Number.isFinite(freight) ? freight : 0,
      discount: Number.isFinite(discount) ? discount : 0,
      productionLeadTime: result.terms.productionLeadTime.trim(),
      quotationCondition: result.terms.quotationCondition.trim(),
      remark: result.terms.remark.trim(),
      profileSnapshot: snapshotForCurrentUser(defaultProfile, result.terms.currency),
    });
    if (!existingCustomer) setCustomerRecords((current) => [...current, customer]);
    setQuoteRecords((current) => [nextQuote, ...current]);
    setActiveQuoteId(nextQuote.id ?? '');
    setQuoteLanguage(nextQuote.language ?? preferences.defaultLanguage);
    setLegacyImportAnalysis(undefined);
    setImportFeedback({
      tone: 'success',
      title: `已生成 ${lines.length} 条自定义报价项`,
      detail: `${result.fileName} · ${result.sheetName}${result.terms.sourceQuoteNo ? ` · 旧编号 ${result.terms.sourceQuoteNo}` : ''}。请继续补全空白字段。`,
    });
    setActiveView('quotes');
  };

  const openDashboardQuote = (dashboardQuote: DashboardQuote) => {
    const record = quoteRecords.find((item) => item.id === dashboardQuote.id)
      ?? quoteRecords.find((item) => item.quoteNo === dashboardQuote.quoteNo);
    if (!record) return;
    setActiveQuoteId(record.id ?? '');
    setQuoteLanguage(dashboardQuote.language);
    setActiveView('quotes');
  };

  const deleteQuoteRecord = (dashboardQuote: DashboardQuote) => {
    const target = quoteRecords.find((record) => record.id === dashboardQuote.id);
    if (!target) return;
    const item = quoteTrashItem(target, quoteRecords, shippingRecords, currentUser.name);
    const quoteIds = new Set(item.quotes.map((record) => record.id));
    const shippingIds = new Set(item.shippingDocuments.map((record) => record.id));
    if (!window.confirm(`确定将“${target.quoteNo}”及关联的 ${trashDocumentCount(item)} 份业务文件移入回收站吗？`)) return;
    const remaining = quoteRecords.filter((record) => !quoteIds.has(record.id));
    setTrashRecords((current) => [item, ...current]);
    setQuoteRecords(remaining);
    setShippingRecords((current) => current.filter((record) => !shippingIds.has(record.id)));
    if (quoteIds.has(activeQuoteId)) setActiveQuoteId(remaining[0]?.id ?? '');
  };

  const deleteShippingRecord = (document: ShippingDocument) => {
    const item = shippingTrashItem(document, currentUser.name);
    if (!window.confirm(`确定将“${document.ciNo} / ${document.packingListNo}”移入回收站吗？`)) return;
    setTrashRecords((current) => [item, ...current]);
    setShippingRecords((current) => current.filter((record) => record.id !== document.id));
    if (activeShippingId === document.id) setActiveShippingId('');
  };

  const restoreTrashItem = (item: DocumentTrashItem) => {
    const error = trashRestoreError(item, quoteRecords, shippingRecords);
    if (error) {
      window.alert(error);
      return;
    }
    setQuoteRecords((current) => [
      ...item.quotes.map((record) => synchronizeQuoteCustomer(
        record,
        customerRecords,
        customerRecords[0] ?? seedCustomers[0],
      )),
      ...current,
    ]);
    setShippingRecords((current) => [...item.shippingDocuments, ...current]);
    setTrashRecords((current) => current.filter((record) => record.id !== item.id));
  };

  const permanentlyDeleteTrashItem = (item: DocumentTrashItem) => {
    if (!window.confirm(`二次确认：永久删除“${item.title}”中的 ${trashDocumentCount(item)} 份业务文件？删除后无法恢复。`)) return;
    setTrashRecords((current) => current.filter((record) => record.id !== item.id));
  };

  const emptyTrash = () => {
    const count = trashRecords.reduce((sum, item) => sum + trashDocumentCount(item), 0);
    if (!count) return;
    if (!window.confirm(`二次确认：永久清空回收站中的 ${count} 份业务文件？此操作无法撤销。`)) return;
    setTrashRecords([]);
  };

  const changeQuoteLanguage = (language: QuoteLanguage) => {
    setQuoteLanguage(language);
    if (quote) patchQuote({ language });
  };

  const generatePi = () => {
    if (!quote) return;
    if (!quote.customerId || !quote.lines.length || quote.lines.some((line) => line.quantity <= 0 || line.unitPrice <= 0)) {
      setImportFeedback({ tone: 'error', title: '暂时不能生成 PI', detail: '请先完成客户信息，并确保至少有一项数量和单价有效的产品。' });
      return;
    }
    const existing = quoteRecords.find((record) =>
      record.sourceQuoteId === quote.id && record.type === 'Proforma Invoice'
    );
    if (existing) {
      setActiveQuoteId(existing.id ?? '');
      setQuoteLanguage(existing.language ?? 'en');
      setImportFeedback({ tone: 'success', title: '已打开关联 PI', detail: existing.piNo });
      return;
    }
    const pi = createPiFromBudget(quote, selectedCustomer, quote.owner);
    setQuoteRecords((current) => [pi, ...current]);
    setActiveQuoteId(pi.id ?? '');
    setQuoteLanguage(pi.language ?? 'en');
    setImportFeedback({ tone: 'success', title: 'PI 已生成', detail: `预算报价 ${quote.quoteNo} 已保留。` });
  };

  const submitQuote = (_requestedStatus: Extract<QuoteStatus, 'Needs Review' | 'Ready to Send'>) => {
    if (!quote) return;
    if (quote.type === 'Proforma Invoice' && quote.confirmedAt) {
      setImportFeedback({ tone: 'warning', title: 'PI 已确认', detail: '请先选择“重新编辑”解除当前确认后再提交。' });
      return;
    }
    const evaluation = evaluateQuoteRules(quote, ruleSets, categoryRecords, 'submit');
    if (hasBlockingRule(evaluation)) {
      const firstBlocking = evaluation.results.find((result) => result.effect === 'block');
      setImportFeedback({
        tone: 'error',
        title: '暂时不能提交报价',
        detail: firstBlocking ? `${firstBlocking.title}：${firstBlocking.body}` : '请先修正系统校验或阻断规则。',
      });
      return;
    }
    const status: Extract<QuoteStatus, 'Needs Review' | 'Ready to Send'> = requiresInternalReview(evaluation)
      ? 'Needs Review'
      : 'Ready to Send';
    const submittedAt = new Date().toISOString();
    const submittedBy = currentUser.name;
    const synchronizedQuote = synchronizeQuoteCustomer(quote, customerRecords, selectedCustomer);
    const nextQuote: Quote = {
      ...synchronizedQuote,
      status,
      submittedAt,
      submittedBy,
      ruleEvaluationSnapshot: evaluation,
      submissionHistory: [
        ...(quote.submissionHistory ?? []),
        { submittedAt, submittedBy, status },
      ],
      updatedAt: submittedAt,
    };
    const nextRecords = quoteRecords.map((record) => record.id === quote.id ? nextQuote : record);
    setQuoteRecords(nextRecords);
    if (!desktopRuntime) {
      const saved = saveStoredRecords(QUOTE_STORAGE_KEY, nextRecords);
      setSaveState(saved ? 'saved' : 'failed');
      setImportFeedback(saved ? {
        tone: status === 'Needs Review' ? 'warning' : 'success',
        title: status === 'Needs Review' ? '报价已标记为需内部复核并保存在本机' : '报价已提交并保存在本机',
        detail: `${new Date(submittedAt).toLocaleString('zh-CN')} · 操作人 ${submittedBy}`,
      } : {
        tone: 'error',
        title: '提交结果未能保存到本机',
        detail: '报价仍保留在当前页面，请不要关闭，并立即到设置中导出完整数据包。',
      });
      return;
    }
    setImportFeedback({
      tone: status === 'Needs Review' ? 'warning' : 'success',
      title: status === 'Needs Review' ? '报价已标记为需内部复核，正在保存到本机' : '报价已提交，正在保存到本机',
      detail: `${new Date(submittedAt).toLocaleString('zh-CN')} · 操作人 ${submittedBy}。请等待顶部显示“已保存在本机”。`,
    });
  };

  const confirmPi = async () => {
    if (!quote || quote.type !== 'Proforma Invoice' || documentChainBusyRef.current) return;
    const invalidLine = !quote.lines.length || quote.lines.some((line) =>
      !line.description.trim() || !Number.isFinite(line.quantity) || line.quantity <= 0 || !Number.isFinite(line.unitPrice) || line.unitPrice <= 0,
    );
    if (!quote.customerId || !selectedCustomer || invalidLine || !quote.paymentTerm.trim() || !quote.tradeTerm.trim() || !quote.validUntil || !quote.profileSnapshot.companyName.trim()) {
      setImportFeedback({ tone: 'error', title: '暂时不能确认订单', detail: '请补全客户、公司主体、付款方式、贸易条款、有效期，以及每项产品的名称、有效数量和单价。' });
      return;
    }
    if (!isCurrentUserProfileValid(currentUser)) {
      setImportFeedback({ tone: 'error', title: '暂时不能确认订单', detail: '请先完成当前操作人资料。' });
      return;
    }
    const candidates = shippingRecords.filter((record) => record.sourcePiId === quote.id);
    const linked = quote.shippingDocumentId
      ? shippingRecords.find((record) => record.id === quote.shippingDocumentId)
      : undefined;
    const trashed = trashRecords.flatMap((item) => item.shippingDocuments).filter((record) =>
      record.sourcePiId === quote.id || record.id === quote.shippingDocumentId,
    );
    if (trashed.length) {
      setImportFeedback({ tone: 'warning', title: '关联出货文件在回收站', detail: '请先从回收站恢复原 CI 与装箱单，系统不会为同一 PI 静默新建替代文件。' });
      return;
    }
    if ((quote.shippingDocumentId && (!linked || linked.sourcePiId !== quote.id)) || candidates.length > 1) {
      setImportFeedback({ tone: 'error', title: '出货文件关联冲突', detail: '该 PI 的关联记录不唯一或指向错误。请先在回收站或出货文件中核对，系统没有改写历史单据。' });
      return;
    }
    documentChainBusyRef.current = true;
    setDocumentChainSaving(true);
    const confirmedAt = new Date().toISOString();
    const shipping = linked ?? candidates[0] ?? createShippingDocumentFromPi(quote, selectedCustomer);
    const reusesExistingShipping = Boolean(linked || candidates[0]);
    const nextQuote: Quote = {
      ...quote,
      confirmedAt,
      confirmedBy: currentUser.name,
      confirmationHistory: [...(quote.confirmationHistory ?? []), { confirmedAt, confirmedBy: currentUser.name }],
      status: 'Won',
      shippingDocumentId: shipping.id,
      updatedAt: confirmedAt,
    };
    const nextQuotes = quoteRecords.map((record) => record.id === quote.id ? nextQuote : record);
    const nextShipping = linked || candidates[0] ? shippingRecords : [shipping, ...shippingRecords];
    try {
      await saveAtomicSnapshot(nextQuotes, nextShipping);
      setQuoteRecords(nextQuotes);
      setShippingRecords(nextShipping);
      setActiveShippingId(shipping.id);
      setActiveView('shipping');
      setSaveState('saved');
      setImportFeedback(reusesExistingShipping
        ? { tone: 'success', title: '订单已重新确认，已打开原有出货文件', detail: `本次 PI 修改不会自动同步到已有 CI 与装箱单。操作人 ${currentUser.name}。` }
        : { tone: 'success', title: '订单已确认，出货文件已生成', detail: `PI、CI 与装箱单已保存。操作人 ${currentUser.name}。` });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : '本机保存失败。');
      setSaveState('failed');
      setImportFeedback({ tone: 'error', title: '订单尚未确认', detail: '本机没有完成本次保存，页面不会跳转。请排除保存问题后重试。' });
    } finally {
      documentChainBusyRef.current = false;
      setDocumentChainSaving(false);
    }
  };

  const reopenPi = async () => {
    if (!quote || quote.type !== 'Proforma Invoice' || documentChainBusyRef.current) return;
    documentChainBusyRef.current = true;
    setDocumentChainSaving(true);
    const nextQuote: Quote = {
      ...quote,
      confirmedAt: undefined,
      confirmedBy: undefined,
      submittedAt: undefined,
      submittedBy: undefined,
      status: 'Draft',
      updatedAt: new Date().toISOString(),
    };
    const nextQuotes = quoteRecords.map((record) => record.id === quote.id ? nextQuote : record);
    try {
      await saveAtomicSnapshot(nextQuotes, shippingRecords);
      setQuoteRecords(nextQuotes);
      setSaveState('saved');
      setImportFeedback({ tone: 'warning', title: 'PI 已恢复为可编辑草稿', detail: '确认与提交历史及既有 CI/装箱单已保留；重新确认时会打开原有下游快照。' });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : '本机保存失败。');
      setSaveState('failed');
      setImportFeedback({ tone: 'error', title: 'PI 仍保持已确认状态', detail: '本机没有完成本次保存，请排除保存问题后重试。' });
    } finally {
      documentChainBusyRef.current = false;
      setDocumentChainSaving(false);
    }
  };

  const openShippingDocuments = async () => {
    if (!quote || documentChainBusyRef.current) return;
    if (quote.type !== 'Proforma Invoice' || !quote.confirmedAt) return;
    const candidates = shippingRecords.filter((record) => record.sourcePiId === quote.id);
    const shipping = quote.shippingDocumentId
      ? shippingRecords.find((record) => record.id === quote.shippingDocumentId)
      : candidates[0];
    if (quote.shippingDocumentId && (!shipping || shipping.sourcePiId !== quote.id)) {
      setImportFeedback({ tone: 'error', title: '无法打开出货文件', detail: '关联记录缺失或冲突。请先检查回收站并恢复原始 CI 与装箱单，系统不会创建替代文件。' });
      return;
    }
    if (candidates.length > 1) {
      setImportFeedback({ tone: 'error', title: '无法打开出货文件', detail: '该 PI 存在多份候选 CI/装箱单。请先人工核对关联，系统不会选择或覆盖历史单据。' });
      return;
    }
    if (!shipping) {
      const trashed = trashRecords.flatMap((item) => item.shippingDocuments).some((record) => record.sourcePiId === quote.id);
      if (trashed) {
        setImportFeedback({ tone: 'warning', title: '关联出货文件在回收站', detail: '请先恢复原始 CI 与装箱单，系统不会为同一 PI 新建替代文件。' });
        return;
      }
      documentChainBusyRef.current = true;
      setDocumentChainSaving(true);
      const created = createShippingDocumentFromPi(quote, selectedCustomer);
      const nextQuote = { ...quote, shippingDocumentId: created.id, updatedAt: new Date().toISOString() };
      const nextQuotes = quoteRecords.map((record) => record.id === quote.id ? nextQuote : record);
      const nextShipping = [created, ...shippingRecords];
      try {
        await saveAtomicSnapshot(nextQuotes, nextShipping);
        setQuoteRecords(nextQuotes);
        setShippingRecords(nextShipping);
        setActiveShippingId(created.id);
        setActiveView('shipping');
        setSaveState('saved');
        setImportFeedback({ tone: 'success', title: '已补建关联出货文件', detail: '这是历史已确认 PI 缺失下游文件时生成的新快照。' });
      } catch (error) {
        setSaveError(error instanceof Error ? error.message : '本机保存失败。');
        setSaveState('failed');
        setImportFeedback({ tone: 'error', title: '未生成出货文件', detail: '本机没有完成本次保存，页面不会跳转。请排除保存问题后重试。' });
      } finally {
        documentChainBusyRef.current = false;
        setDocumentChainSaving(false);
      }
      return;
    }
    setActiveShippingId(shipping.id);
    setActiveView('shipping');
  };

  const patchShippingDocument = (patch: Partial<ShippingDocument>) => {
    setShippingRecords((current) => current.map((record) =>
      record.id === activeShippingId
        ? { ...record, ...patch, updatedAt: new Date().toISOString() }
        : record
    ));
  };

  const exportCurrentQuote = async () => {
    if (!quote) return;
    try {
      const document={...quoteDocument(quote,selectedCustomer),appearance:documentAppearance(preferences.appearance)};
      await saveExport(await renderExcel([document]),`${document.kind}-${document.number}.xlsx`);
      setImportFeedback({ tone: 'success', title: 'Excel 已导出', detail: '文件可在 Excel 或 WPS 中继续编辑。' });
    } catch (error) {
      setImportFeedback({ tone: 'error', title: 'Excel 导出失败', detail: error instanceof Error ? error.message : '请稍后重试。' });
    }
  };

  const activeShipping = shippingRecords.find((record) => record.id === activeShippingId);
  const activeShippingPi = activeShipping
    ? quoteRecords.find((record) => record.id === activeShipping.sourcePiId)
    : undefined;
  const sourceQuote = quote ? quoteRecords.find((record) => record.id === quote.sourceQuoteId) : undefined;
  const linkedPi = quote ? quoteRecords.find((record) => record.sourceQuoteId === quote.id && record.type === 'Proforma Invoice') : undefined;

  const exportActiveShipping = async () => {
    if (!activeShipping) return;
    const pi = quoteRecords.find((record) => record.id === activeShipping.sourcePiId);
    if (!pi) return;
    try {
      const appearance=documentAppearance(preferences.appearance);
      const documents=(["ci","packing"] as const).map(kind=>({...shipmentDocument(activeShipping,pi,kind),appearance}));
      await saveExport(await renderExcel(documents),`Shipment-${documents[0].number}.xlsx`);
      patchShippingDocument({ status: 'Exported' });
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Excel 导出失败，请稍后重试。');
    }
  };

  const printPi = () => {
    if (!quote) return;
    const d={...quoteDocument(quote,selectedCustomer),appearance:documentAppearance(preferences.appearance)};
    void renderPdf(d).then(blob=>saveExport(blob,`${d.kind}-${d.number}.pdf`)).then(path=>setImportFeedback({tone:'success',title:'PDF 已生成',detail:`请打开导出的 PDF 进行打印：${path}`})).catch(e=>setImportFeedback({tone:'error',title:'PDF 导出失败',detail:e instanceof Error?e.message:'请重试'}));
  };

  const workbench = quote ? (
    <QuoteWorkbench
      quote={quote}
      customers={customerRecords}
      products={filteredProducts}
      selectedCustomer={selectedCustomer}
      ruleEvaluation={displayedRuleEvaluation}
      language={quoteLanguage}
      profiles={profileRecords}
      preferences={preferences}
      importFeedback={importFeedback}
      saveState={saveState}
      saveError={saveError}
      onPatchQuote={patchQuote}
      onSubmitQuote={submitQuote}
      onAddProduct={addProduct}
      onAddCustomLine={addCustomLine}
      onUpdateLine={updateLine}
      onMoveLine={moveLine}
      onRemoveLine={removeLine}
      onPrintPi={printPi}
      onLanguageChange={changeQuoteLanguage}
      onCreateCustomer={createCustomer}
      onProfileChange={applyQuoteProfile}
      sourceQuote={sourceQuote}
      linkedPi={linkedPi}
      hasExistingShipping={(() => {
        const candidates = shippingRecords.filter((record) => record.sourcePiId === quote.id);
        return candidates.length === 1
          && (!quote.shippingDocumentId || candidates[0].id === quote.shippingDocumentId);
      })()}
      onOpenQuote={(quoteId) => { setActiveQuoteId(quoteId); setActiveView('quotes'); }}
      onGeneratePi={generatePi}
      onConfirmPi={confirmPi}
      onReopenPi={reopenPi}
      onOpenShipping={openShippingDocuments}
      onExportExcel={() => void exportCurrentQuote()}
    />
  ) : <QuoteEmptyState onNewQuote={startNewQuote} onImportLegacyQuote={(file) => void handleImportLegacyQuote(file)} />;

  if (desktopRuntime && desktopStartupError) {
    return (
      <main className="app-shell">
        <section className="library-panel">
          <h1>本机数据未打开</h1>
          <p>{desktopStartupError}</p>
          <p>为防止数据丢失，系统没有写入任何新的业务数据。请检查磁盘空间或应用权限后重新打开。</p>
          <button className="button primary" type="button" onClick={() => window.location.reload()}>重新尝试打开</button>
        </section>
      </main>
    );
  }

  if (desktopRuntime && !desktopStorageReady) {
    return (
      <main className="app-shell">
        <section className="library-panel"><h1>正在打开本机数据</h1><p>正在确认数据库和产品图片文件，请稍候。</p></section>
      </main>
    );
  }

  return (
    <AppearanceProvider value={preferences.appearance}>
      <div className="app-shell" inert={documentChainSaving}>
        <Sidebar
          items={navItems}
          activeView={activeView}
          currentUser={currentUser.name || '未设置'}
          saveState={saveState}
          onChange={changeView}
          onOpenExchangeReference={() => { void openGoogleFinanceUsdCnyReference(); }}
        />
        <div className={`workspace ${activeView === 'dashboard' ? 'dashboard-workspace' : ''}`}>
          {activeView !== 'dashboard' && quote ? (
            <CommandBar
              quote={quote}
              search={search}
              activeView={activeView}
              onSearchChange={setSearch}
              onNewQuote={startNewQuote}
              onPrintPi={printPi}
            />
          ) : null}
          {showDmgInstallNotice ? (
            <aside className="desktop-install-notice" role="status">
              <div>
                <strong>当前正从安装镜像运行</strong>
                <p>请将 DMG 中的“外贸报价系统.app”拖入“应用程序”，再弹出 DMG 并从“应用程序”启动。现有本机业务数据不会被删除。</p>
              </div>
              <button className="button ghost compact" type="button" onClick={() => setShowDmgInstallNotice(false)}>本次关闭提示</button>
            </aside>
          ) : null}
          <main className="main-grid single-pane">
            <section className="primary-pane">
              {activeView === 'dashboard' ? (
                <DashboardView
                  quotes={dashboardQuoteRecords}
                  tasks={[]}
                  followUps={[]}
                  currentUser={currentUser.name}
                  onNewQuote={startNewQuote}
                  onOpenQuote={openDashboardQuote}
                  onDeleteQuote={deleteQuoteRecord}
                  onImportInquiry={handleImportInquiry}
                  onImportLegacyQuote={handleImportLegacyQuote}
                  importFeedback={importFeedback}
                />
              ) : activeView === 'quotes' ? (
                workbench
              ) : activeView === 'rules' ? (
                <RuleManagerView
                  ruleSets={ruleSets}
                  categories={categoryRecords}
                  actor={currentUser.name}
                  onSaveDraft={saveRuleDraft}
                  onCreateDraft={createRuleDraft}
                  onPublish={publishLocalRuleSet}
                />
              ) : activeView === 'shipping' ? (
                activeShipping && activeShippingPi ? <ShippingDocumentsView
                  document={activeShipping}
                  pi={activeShippingPi}
                  sourceBudget={quoteRecords.find((record) => record.id === activeShipping.sourceBudgetId)}
                  saveState={saveState}
                  onBackQuote={() => {
                    setActiveQuoteId(activeShipping.sourcePiId);
                    setActiveView('quotes');
                  }}
                  onPatch={patchShippingDocument}
                  onExport={() => void exportActiveShipping()}
                /> : <ShippingDocumentsIndex documents={shippingRecords} quotes={quoteRecords} onOpen={setActiveShippingId} onDelete={deleteShippingRecord} />
              ) : activeView === 'trash' ? (
                <TrashView items={trashRecords} onRestore={restoreTrashItem} onDeleteForever={permanentlyDeleteTrashItem} onEmpty={emptyTrash} />
              ) : (
                <LibraryView
                view={activeView}
                products={filteredProducts}
                allProducts={productRecords}
                customers={filteredCustomers}
                categories={categoryRecords}
                profiles={profileRecords}
                profileVersions={profileVersions}
                ruleSets={ruleSets}
                preferences={preferences}
                quote={quote}
                currentUser={currentUser}
                quotes={quoteRecords}
                shippingDocuments={shippingRecords}
                quoteLanguage={quoteLanguage}
                recentQuotes={[]}
                alerts={priceAlerts}
                onAddProduct={addProduct}
                onOpenQuotes={() => changeView('quotes')}
                onImportProducts={handleImportProducts}
                onImportCustomers={handleImportCustomers}
                onCreateCustomer={createCustomer}
                onCreateProduct={createProduct}
                onDeleteCustomer={deleteCustomer}
                onDeleteProduct={deleteProduct}
                onAddCategory={addCategory}
                onRenameCategory={renameCategory}
                onDeleteCategory={deleteCategory}
                onSaveProfile={saveProfile}
                onDeleteProfile={deleteProfile}
                onSetDefaultProfile={setDefaultProfile}
                onImportProfile={importProfile}
                onPreferencesChange={(patch) => {
                  if (patch.defaultProfileId) {
                    setProfileRecords((current) => current.map((profile) => ({
                      ...profile,
                      isDefault: profile.id === patch.defaultProfileId,
                    })));
                  }
                  setPreferences((current) => ({ ...current, ...patch }));
                }}
                onApplyPersonalSettings={applyPersonalSettings}
                onUserProfileChange={setCurrentUser}
                onRestoreBusinessData={restoreBusinessData}
                trash={trashRecords}
                importFeedback={importFeedback}
                />
              )}
            </section>
          </main>
        </div>
      </div>

      {documentChainSaving ? <div className="document-chain-saving" role="status" aria-live="assertive"><div><strong>正在保存单据链</strong><span>请稍候，保存完成前暂不能修改其它资料。</span></div></div> : null}

      {quote ? <div className="global-print-preview" aria-hidden="true">
        <PiPreview
          quote={quote}
          customer={selectedCustomer}
          language={quoteLanguage}
          onLanguageChange={changeQuoteLanguage}
          onPrint={printPi}
        />
      </div> : null}
      {!isCurrentUserProfileValid(currentUser) ? <FirstRunProfileDialog initialProfile={currentUser} onSave={setCurrentUser} /> : null}
      {legacyImportAnalysis ? <LegacyQuoteImportDialog analysis={legacyImportAnalysis} onClose={() => setLegacyImportAnalysis(undefined)} onConfirm={confirmLegacyQuoteImport} /> : null}
    </AppearanceProvider>
  );
}

export default App;
