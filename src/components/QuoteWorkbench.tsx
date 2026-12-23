import { DocumentOutput } from './DocumentOutput';
import { DocumentWorkspace } from './DocumentWorkspace';
import { ProductLinesEditor } from './ProductLinesEditor';
import { quoteDocument } from '../utils/documentModel';
import {
  BadgeDollarSign,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  FileCheck2,
  FileSpreadsheet,
  ImagePlus,
  ListChecks,
  RefreshCw,
  Plus,
  Printer,
  PackageCheck,
  Trash2,
  Upload,
  UserRound,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { paymentTermLabels, quoteTypeLabels, statusLabels } from '../data/i18n';
import { lineAmount, money, subtotal, total } from '../utils/calculations';
import type {
  Customer,
  AppPreferences,
  ImportFeedback,
  Product,
  Quote,
  QuoteLanguage,
  QuoteLine,
  QuoteProfile,
  RuleEvaluationSnapshot,
  QuoteStatus,
  QuoteType,
  TradeTerm,
} from '../types';
import { imageFileFromClipboard, imageFileToQuoteImage } from '../utils/media';
import { CustomerDrawer } from './ManagementDialogs';
import { PiPreview } from './PiPreview';
import { StoredMediaImage } from './StoredMediaImage';

interface QuoteWorkbenchProps {
  quote: Quote;
  customers: Customer[];
  products: Product[];
  selectedCustomer: Customer;
  ruleEvaluation?: RuleEvaluationSnapshot;
  language: QuoteLanguage;
  profiles: QuoteProfile[];
  preferences: AppPreferences;
  importFeedback?: ImportFeedback;
  saveState: 'saving' | 'saved' | 'failed';
  saveError?: string;
  onPatchQuote: (patch: Partial<Quote>) => void;
  onSubmitQuote: (status: Extract<QuoteStatus, 'Needs Review' | 'Ready to Send'>) => void;
  onAddProduct: (productId: string) => void;
  onAddCustomLine: () => void;
  onUpdateLine: (lineId: string, patch: Partial<QuoteLine>) => void;
  onMoveLine: (lineId: string, direction: 'up' | 'down') => void;
  onRemoveLine: (lineId: string) => void;
  onPrintPi: () => void;
  onLanguageChange: (language: QuoteLanguage) => void;
  onCreateCustomer: (customer: Omit<Customer, 'id'>) => Customer;
  onProfileChange: (profileId: string) => void;
  sourceQuote?: Quote;
  linkedPi?: Quote;
  hasExistingShipping: boolean;
  onOpenQuote: (quoteId: string) => void;
  onGeneratePi: () => void;
  onConfirmPi: () => Promise<void>;
  onReopenPi: () => Promise<void>;
  onOpenShipping: () => Promise<void>;
  onExportExcel: () => void;
}

const quoteTypes: QuoteType[] = ['Budget Quote', 'Product Quote', 'Proforma Invoice'];
const statuses: QuoteStatus[] = ['Draft', 'Needs Review', 'Ready to Send', 'Sent', 'Won'];
const quotationConditionTemplates = [
  {
    id: 'standard',
    label: '标准报价条件',
    value: 'Prices are based on the listed specifications and quantities. Any changes require requotation.',
  },
  {
    id: 'shipping-excluded',
    label: '不含运费及税费',
    value: 'Prices exclude shipping, customs duties and local taxes unless otherwise stated.',
  },
  {
    id: 'order-confirmation',
    label: '以订单最终确认为准',
    value: 'Production and delivery are subject to final specification, quantity and order confirmation.',
  },
] as const;

const steps = [
  { id: 1, title: '客户信息', description: '客户与单据基础', icon: UserRound },
  { id: 2, title: '报价明细', description: '产品、数量与单价', icon: ListChecks },
  { id: 3, title: '价格与条款', description: '运费、折扣与条件', icon: BadgeDollarSign },
  { id: 4, title: '确认提交', description: '规则结果与 PI 预览', icon: FileCheck2 },
] as const;

const toNumber = (value: string) => {
  const next = Number.parseFloat(value);
  return Number.isFinite(next) ? next : 0;
};

export function QuoteWorkbench({
  quote,
  customers,
  products,
  selectedCustomer,
  ruleEvaluation,
  language,
  profiles,
  preferences,
  importFeedback,
  saveState,
  saveError,
  onPatchQuote,
  onSubmitQuote,
  onAddProduct,
  onAddCustomLine,
  onUpdateLine,
  onMoveLine,
  onRemoveLine,
  onPrintPi,
  onLanguageChange,
  onCreateCustomer,
  onProfileChange,
  sourceQuote,
  linkedPi,
  hasExistingShipping,
  onOpenQuote,
  onGeneratePi,
  onConfirmPi,
  onReopenPi,
  onOpenShipping,
  onExportExcel,
}: QuoteWorkbenchProps) {
  const [activeStep, setActiveStep] = useState(1);
  const [productToAdd, setProductToAdd] = useState(products[0]?.id ?? '');
  const [errors, setErrors] = useState<string[]>([]);
  const [pendingPiAction, setPendingPiAction] = useState<'confirm' | 'reopen'>();
  const [piActionBusy, setPiActionBusy] = useState(false);
  const piActionTriggerRef = useRef<HTMLButtonElement>(null);
  const piActionCancelRef = useRef<HTMLButtonElement>(null);
  const piActionConfirmRef = useRef<HTMLButtonElement>(null);
  const ruleResults = ruleEvaluation?.results ?? [];
  const ruleHistoryUnknown = Boolean(quote.submittedAt && !ruleEvaluation);
  const review = ruleResults.filter((result) => result.effect === 'require_review');
  const blocking = ruleResults.filter((result) => result.effect === 'block');

  useEffect(() => {
    setActiveStep(1);
    setErrors([]);
  }, [quote.quoteNo]);

  useEffect(() => {
    if (!products.some((product) => product.id === productToAdd)) {
      setProductToAdd(products[0]?.id ?? '');
    }
  }, [productToAdd, products]);

  const closePiActionDialog = () => {
    if (piActionBusy) return;
    setPendingPiAction(undefined);
    requestAnimationFrame(() => piActionTriggerRef.current?.focus());
  };

  useEffect(() => {
    if (!pendingPiAction) return;
    piActionCancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePiActionDialog();
        return;
      }
      if (event.key !== 'Tab') return;
      const first = piActionCancelRef.current;
      const last = piActionConfirmRef.current;
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingPiAction, piActionBusy]);

  const validationFor = (step: number) => {
    if (step === 1) {
      return [
        !quote.customerId ? '请选择客户' : '',
        !quote.quoteNo.trim() ? '请填写报价编号' : '',
        quote.type === 'Proforma Invoice' && !quote.piNo.trim() ? '请填写 PI 编号' : '',
        !quote.owner.trim() ? '请填写负责人' : '',
      ].filter(Boolean);
    }

    if (step === 2) {
      const nextErrors: string[] = [];
      if (!quote.lines.length) nextErrors.push('至少添加一个报价产品');
      quote.lines.forEach((line, index) => {
        if (!line.description.trim()) nextErrors.push(`第 ${index + 1} 行缺少产品描述`);
        if (line.quantity <= 0) nextErrors.push(`第 ${index + 1} 行数量必须大于 0`);
        if (line.unitPrice <= 0) nextErrors.push(`第 ${index + 1} 行单价必须大于 0`);
      });
      return nextErrors;
    }

    if (step === 3) {
      return [
        !quote.paymentTerm.trim() ? '请选择付款方式' : '',
        !quote.validUntil ? '请选择报价有效期' : '',
        quote.tradeTerm === 'DDP' && quote.freight <= 0 ? 'DDP 报价必须填写运费' : '',
      ].filter(Boolean);
    }

    return [];
  };

  const runPiAction = async () => {
    if (!pendingPiAction || piActionBusy) return;
    setPiActionBusy(true);
    try {
      if (pendingPiAction === 'confirm') await onConfirmPi();
      else await onReopenPi();
      closePiActionDialog();
    } finally {
      setPiActionBusy(false);
    }
  };

  const goToStep = (target: number) => {
    if (target > activeStep) {
      const firstInvalidStep = Array.from({ length: target - 1 }, (_, index) => index + 1)
        .find((step) => validationFor(step).length);
      if (firstInvalidStep) {
        setActiveStep(firstInvalidStep);
        setErrors(validationFor(firstInvalidStep));
        return;
      }
    }
    setErrors([]);
    setActiveStep(target);
  };

  const handleSubmit = () => {
    const firstInvalidStep = [1, 2, 3].find((step) => validationFor(step).length);
    if (firstInvalidStep) {
      setActiveStep(firstInvalidStep);
      setErrors(validationFor(firstInvalidStep));
      return;
    }
    onSubmitQuote(review.length ? 'Needs Review' : 'Ready to Send');
  };

  return (
    <div className="guided-quote">
      <header className="guided-heading">
        <div>
          <div className="quote-context">
            <span>{quote.quoteNo}</span>
            <span className={`status-pill status-${quote.status.toLowerCase().replace(/\s+/g, '-')}`}>
              {statusLabels[quote.status]}
            </span>
            <span className={`autosave-state ${saveState === 'failed' ? 'failed' : ''}`}>
              {saveState === 'saved' ? <Check size={13} /> : <CircleAlert size={13} />}
              {saveState === 'saved'
                ? '当前修改已保存在本机'
                : saveState === 'saving'
                  ? '正在保存到本机…'
                  : saveError || '本机保存失败，请先导出完整数据包'}
            </span>
          </div>
          <h1>{quote.type === 'Proforma Invoice' ? '形式发票 PI' : '报价编辑台'}</h1>
          <p>{selectedCustomer.company || selectedCustomer.contact} · {selectedCustomer.country || '未填写国家 / 地区'} · 负责人 {quote.owner}</p>
        </div>
        <div className="guided-heading-actions">
          {quote.type !== 'Proforma Invoice' ? (
            <button className="button primary" type="button" onClick={onGeneratePi}><ArrowRight size={16} /><span>{linkedPi ? '打开关联 PI' : '生成 PI'}</span></button>
          ) : quote.confirmedAt ? (
            <><button className="button ghost" type="button" disabled={piActionBusy} onClick={(event) => { piActionTriggerRef.current = event.currentTarget; setPendingPiAction('reopen'); }}>重新编辑</button><button className="button primary" type="button" disabled={piActionBusy} onClick={() => void onOpenShipping()}><PackageCheck size={16} /><span>打开 CI 与装箱单</span></button></>
          ) : (
            <button className="button primary" type="button" disabled={piActionBusy} onClick={(event) => { piActionTriggerRef.current = event.currentTarget; setPendingPiAction('confirm'); }}><FileCheck2 size={16} /><span>确认订单</span></button>
          )}
        </div>
      </header>

      <div className="document-chain" aria-label="单据来源关系">
        {sourceQuote ? <button type="button" onClick={() => onOpenQuote(sourceQuote.id ?? '')}>预算报价 {sourceQuote.quoteNo}</button> : <strong>预算报价 {quote.quoteNo}</strong>}
        {quote.type === 'Proforma Invoice' || linkedPi ? <><ArrowRight size={14} />{quote.type === 'Proforma Invoice' ? <strong>PI {quote.piNo}</strong> : <button type="button" onClick={() => onOpenQuote(linkedPi?.id ?? '')}>PI {linkedPi?.piNo}</button>}</> : null}
        {quote.submittedAt ? <span className="document-submitted"><Check size={13} />已提交 · {new Date(quote.submittedAt).toLocaleString('zh-CN')} · {quote.submittedBy}</span> : null}
        {!quote.submittedAt && quote.submissionHistory?.length ? <span className="document-resubmit"><CircleAlert size={13} />内容已修改，需重新提交</span> : null}
        {quote.confirmedAt ? <span className="document-confirmed"><Check size={13} />已确认 · {new Date(quote.confirmedAt).toLocaleString('zh-CN')}</span> : null}
      </div>

      {importFeedback ? (
        <div className={`guided-notice ${importFeedback.tone}`} role="status">
          <CircleAlert size={17} />
          <div><strong>{importFeedback.title}</strong><span>{importFeedback.detail}</span></div>
        </div>
      ) : null}

      {pendingPiAction ? <div className="dialog-layer" role="presentation">
        <button className="dialog-backdrop" type="button" aria-label="关闭" disabled={piActionBusy} onClick={closePiActionDialog} />
        <section className="category-dialog pi-action-dialog" role="dialog" aria-modal="true" aria-labelledby="pi-action-title">
          <header><div><FileCheck2 size={20} /><div><h2 id="pi-action-title">{pendingPiAction === 'confirm' ? hasExistingShipping ? '重新确认 PI' : '确认订单' : '重新编辑 PI'}</h2><p>{pendingPiAction === 'confirm' ? hasExistingShipping ? '确认记录会更新，随后打开已有的 CI 与装箱单。' : '确认后会保存 PI 确认记录，并生成关联的 CI 与装箱单。' : '这会解除当前确认和提交状态；已有 CI 与装箱单将保留为原始快照。'}</p></div></div></header>
          <p className="privacy-note">{pendingPiAction === 'confirm' ? hasExistingShipping ? '已有下游文件不会自动同步本次 PI 修改。保存完成前不会跳转。' : '请仅在客户已确认该 PI 后继续。保存完成前不会跳转。' : '重新编辑后需要再次确认；已有下游单据不会被自动更新。'}</p>
          <footer><button ref={piActionCancelRef} className="button ghost" type="button" disabled={piActionBusy} onClick={closePiActionDialog}>取消</button><button ref={piActionConfirmRef} className="button primary" type="button" disabled={piActionBusy} onClick={() => void runPiAction()}>{piActionBusy ? '正在保存…' : pendingPiAction === 'confirm' ? hasExistingShipping ? '确认并打开已有文件' : '确认并生成' : '确认重新编辑'}</button></footer>
        </section>
      </div> : null}

      <DocumentWorkspace key={quote.id ?? quote.quoteNo} summary={<><span>{quote.lines.length} 项产品 · 整单总额</span><strong>{money(total(quote),quote.profileSnapshot.currency)}</strong></>} editor={active => <div className="editor-column">
        <nav className="editor-section-nav" aria-label="填写分区"><a href="#quote-customer">01 客户与单据</a><a href="#quote-products">02 产品与报价</a><a href="#quote-terms">03 价格与条款</a><a href="#quote-review">04 核对与提交</a></nav>
        {errors.length ? <div className="step-errors" role="alert">{errors.join('；')}</div> : null}
        <fieldset disabled={Boolean(quote.confirmedAt)} className="v2-section" id="quote-customer"><CustomerStep quote={quote} customers={customers} selectedCustomer={selectedCustomer} profiles={profiles} onPatchQuote={onPatchQuote} onCreateCustomer={onCreateCustomer} onProfileChange={onProfileChange}/></fieldset>
        <ProductLinesEditor isActive={active} readOnly={Boolean(quote.confirmedAt)} quote={quote} products={products} onAddProduct={onAddProduct} onAddCustomLine={onAddCustomLine} onUpdateLine={onUpdateLine} onMoveLine={onMoveLine} onRemoveLine={onRemoveLine} showChineseDescription={preferences.showChineseDescription}/>
        <fieldset disabled={Boolean(quote.confirmedAt)} className="v2-section" id="quote-terms"><TermsStep quote={quote} ruleResults={ruleResults} ruleHistoryUnknown={ruleHistoryUnknown} onPatchQuote={onPatchQuote} tradeTerms={preferences.tradeTerms} paymentTerms={preferences.paymentTerms}/></fieldset>
        <section className="v2-section submission-section" id="quote-review"><h2>核对与提交</h2><p>{blocking.length ? `有 ${blocking.length} 项阻断需要修正` : review.length ? `有 ${review.length} 项需要内部复核` : '填写完成后，核对文档并保存提交记录。'}</p><button className="button primary" type="button" disabled={Boolean(quote.confirmedAt) || Boolean(quote.submittedAt) || Boolean(blocking.length)} onClick={handleSubmit}>{quote.submittedAt?'已提交并保存':blocking.length?'请先修正阻断项':review.length?'标记复核并提交':'确认并提交'}</button></section>
      </div>} preview={active => <div className="preview-page"><label className="document-language">客户文档语言<select value={language} onChange={e=>onLanguageChange(e.target.value as QuoteLanguage)} disabled={Boolean(quote.confirmedAt)}><option value="en">English</option><option value="es">Español</option><option value="fr">Français</option><option value="ar">العربية</option></select></label><DocumentOutput active={active} document={quoteDocument(quote,selectedCustomer)}/></div>}/>
    </div>
  );
}

function CustomerStep({
  quote,
  customers,
  selectedCustomer,
  profiles,
  onPatchQuote,
  onCreateCustomer,
  onProfileChange,
}: {
  quote: Quote;
  customers: Customer[];
  selectedCustomer: Customer;
  profiles: QuoteProfile[];
  onPatchQuote: (patch: Partial<Quote>) => void;
  onCreateCustomer: (customer: Omit<Customer, 'id'>) => Customer;
  onProfileChange: (profileId: string) => void;
}) {
  const [customerDrawerOpen, setCustomerDrawerOpen] = useState(false);
  return (
    <div className="step-content">
      <div className="step-title"><div><span>01</span><h2>客户与单据信息</h2></div><p>先确认报价对象和基础编号，后续步骤会持续使用这些信息。</p></div>
      <div className="guided-form-grid">
        <label className="field-wide">客户<div className="field-with-action"><select value={quote.customerId} onChange={(event) => onPatchQuote({ customerId: event.target.value })}>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.company || customer.contact} · {customer.country || '未填写国家 / 地区'}</option>)}</select><button className="button ghost" type="button" onClick={() => setCustomerDrawerOpen(true)}><Plus size={16} />新建客户</button></div></label>
        <label className="field-wide">公司抬头<div className="field-with-action"><select value={quote.profileId} onChange={(event) => onProfileChange(event.target.value)}>{profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}{profile.isDefault ? ' · 默认' : ''}</option>)}</select><button className="icon-button" type="button" title="重新载入当前公司抬头" onClick={() => onProfileChange(quote.profileId)}><RefreshCw size={16} /></button></div></label>
        <label>报价类型<select value={quote.type} disabled={quote.type === 'Proforma Invoice'} onChange={(event) => onPatchQuote({ type: event.target.value as QuoteType })}>{quote.type === 'Proforma Invoice' ? <option value="Proforma Invoice">{quoteTypeLabels['Proforma Invoice']}</option> : quoteTypes.filter((type) => type !== 'Proforma Invoice').map((type) => <option key={type} value={type}>{quoteTypeLabels[type]}</option>)}</select></label>
        <label>当前状态<select value={quote.status} onChange={(event) => onPatchQuote({ status: event.target.value as QuoteStatus })}>{statuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select></label>
        <label>报价编号<input value={quote.quoteNo} onChange={(event) => onPatchQuote({ quoteNo: event.target.value })} /></label>
        {quote.type === 'Proforma Invoice' ? <label>PI 编号<input value={quote.piNo} onChange={(event) => onPatchQuote({ piNo: event.target.value, quoteNo: event.target.value })} /></label> : null}
        <label className="field-wide">负责人<input value={quote.owner} onChange={(event) => onPatchQuote({ owner: event.target.value })} /></label>
      </div>
      <div className="customer-summary">
        <div><span>联系人</span><strong>{selectedCustomer.contact || '未填写'}</strong></div>
        <div><span>国家 / 地区</span><strong>{selectedCustomer.country || '未填写'}</strong></div>
        <div><span>邮箱</span><strong>{selectedCustomer.email || '未填写'}</strong></div>
        <div><span>货代</span><strong>{selectedCustomer.forwarder || '未填写'}</strong></div>
        <div className="customer-address"><span>收货地址</span><strong title={selectedCustomer.address}>{selectedCustomer.address || '未填写'}</strong></div>
      </div>
      <div className="selected-profile-summary"><BuildingProfile profileName={quote.profileSnapshot.name} companyName={quote.profileSnapshot.companyName} bankName={quote.profileSnapshot.bankName} /></div>
      <CustomerDrawer open={customerDrawerOpen} owner={quote.owner} onClose={() => setCustomerDrawerOpen(false)} onSave={(customer) => { const saved = onCreateCustomer(customer); onPatchQuote({ customerId: saved.id, customerSnapshot: { ...saved } }); return saved; }} />
    </div>
  );
}

function BuildingProfile({ profileName, companyName, bankName }: { profileName: string; companyName: string; bankName: string }) {
  return <><span>当前公司抬头</span><strong>{profileName}</strong><p>{companyName} · {bankName || '未填写银行'}</p></>;
}

function LinesStep({
  quote,
  products,
  productToAdd,
  onProductSelection,
  onAddProduct,
  onAddCustomLine,
  onUpdateLine,
  onMoveLine,
  onRemoveLine,
  showChineseDescription,
}: {
  quote: Quote;
  products: Product[];
  productToAdd: string;
  onProductSelection: (id: string) => void;
  onAddProduct: (productId: string) => void;
  onAddCustomLine: () => void;
  onUpdateLine: (lineId: string, patch: Partial<QuoteLine>) => void;
  onMoveLine: (lineId: string, direction: 'up' | 'down') => void;
  onRemoveLine: (lineId: string) => void;
  showChineseDescription: boolean;
}) {
  const [activeImageLineId, setActiveImageLineId] = useState('');
  const [imageNotice, setImageNotice] = useState('');

  const attachImage = async (lineId: string, file?: File | null) => {
    if (!file) return;
    try {
      const image = await imageFileToQuoteImage(file);
      onUpdateLine(lineId, { image });
      setImageNotice('图片已添加到当前产品项。');
    } catch (error) {
      setImageNotice(error instanceof Error ? error.message : '图片添加失败。');
    }
  };

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (!event.clipboardData) return;
      const file = imageFileFromClipboard(event.clipboardData.items);
      if (!file) return;
      if (!activeImageLineId || !quote.lines.some((line) => line.id === activeImageLineId)) {
        setImageNotice('请先点击需要添加图片的产品行，再粘贴图片。');
        return;
      }
      event.preventDefault();
      void attachImage(activeImageLineId, file);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [activeImageLineId, quote.lines]);

  return (
    <div className="step-content">
      <div className="step-title with-actions"><div><span>02</span><h2>报价明细</h2></div><div className="inline-actions"><select aria-label="选择产品" value={productToAdd} onChange={(event) => onProductSelection(event.target.value)}>{products.length ? products.map((product) => <option key={product.id} value={product.id}>{product.nameZh} · {product.name}</option>) : <option value="">没有匹配的产品</option>}</select><button className="button compact" type="button" disabled={!productToAdd} onClick={() => onAddProduct(productToAdd)}><Plus size={16} />添加</button><button className="button compact ghost" type="button" onClick={onAddCustomLine}><Plus size={16} />自定义</button></div></div>
      <div className="table-scroll guided-table-scroll">
        <table className="quote-table">
          <thead><tr><th>产品描述与图片</th><th>规格</th><th>数量</th><th>单位</th><th>单价</th><th>金额</th><th aria-label="操作" /></tr></thead>
          <tbody>
            {quote.lines.map((line, index) => (
              <tr key={line.id} className={activeImageLineId === line.id ? 'image-target-row' : ''} onFocusCapture={() => setActiveImageLineId(line.id)} onClick={() => setActiveImageLineId(line.id)}>
                <td><div className="product-description-cell"><LineImageControl line={line} onFile={(file) => void attachImage(line.id, file)} onRemove={() => onUpdateLine(line.id, { image: undefined })} /><div className="description-inputs"><input aria-label="英文产品描述" value={line.description} onChange={(event) => onUpdateLine(line.id, { description: event.target.value })} />{showChineseDescription ? <input aria-label="中文产品描述" className="sub-input" value={line.descriptionZh} onChange={(event) => onUpdateLine(line.id, { descriptionZh: event.target.value })} /> : null}</div></div></td>
                <td><input aria-label="规格" value={line.specification} onChange={(event) => onUpdateLine(line.id, { specification: event.target.value })} /></td>
                <td><input aria-label="数量" type="number" min="0" value={line.quantity} onChange={(event) => onUpdateLine(line.id, { quantity: toNumber(event.target.value) })} /></td>
                <td><input aria-label="单位" value={line.unit} onChange={(event) => onUpdateLine(line.id, { unit: event.target.value })} /></td>
                <td><input aria-label="单价" type="number" min="0" step="0.01" value={line.unitPrice} onChange={(event) => onUpdateLine(line.id, { unitPrice: toNumber(event.target.value) })} /></td>
                <td className="amount-cell">{money(lineAmount(line), quote.profileSnapshot.currency)}</td>
                <td>
                  <div className="line-row-actions">
                    <div className="line-move-actions">
                      <button className="icon-button" type="button" disabled={index === 0} onClick={() => onMoveLine(line.id, 'up')} title="上移报价项" aria-label="上移报价项"><ArrowUp size={15} /></button>
                      <button className="icon-button" type="button" disabled={index === quote.lines.length - 1} onClick={() => onMoveLine(line.id, 'down')} title="下移报价项" aria-label="下移报价项"><ArrowDown size={15} /></button>
                    </div>
                    <button className="icon-button danger" type="button" onClick={() => onRemoveLine(line.id)} title="删除明细" aria-label="删除报价项"><Trash2 size={16} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!quote.lines.length ? <div className="table-empty"><ListChecks size={25} /><strong>还没有报价明细</strong><span>从上方选择产品，或添加自定义项目。</span></div> : null}
      </div>
      <div className="image-paste-hint"><ImagePlus size={15} /><span>点击产品行后，可直接按 Command/Control + V 粘贴图片。</span>{imageNotice ? <strong>{imageNotice}</strong> : null}</div>
      <div className="line-footer"><span>{quote.lines.length} 项产品 · 整单总额</span><strong>产品小计 {money(subtotal(quote), quote.profileSnapshot.currency)}</strong></div>
    </div>
  );
}

function LineImageControl({
  line,
  onFile,
  onRemove,
}: {
  line: QuoteLine;
  onFile: (file?: File) => void;
  onRemove: () => void;
}) {
  return (
    <div className={`line-image-control ${line.image ? 'has-image' : ''}`} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); onFile(event.dataTransfer.files[0]); }}>
      <label title={line.image ? '替换图片' : '上传图片'}>
        <input className="visually-hidden" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => onFile(event.target.files?.[0])} />
        {line.image ? <StoredMediaImage image={line.image} alt={line.description} /> : <><Upload size={18} /><span>图片</span></>}
      </label>
      {line.image ? <button type="button" title="删除图片" onClick={onRemove}><Trash2 size={13} /></button> : null}
    </div>
  );
}

function DiscountInput({ value, onCommit }: { value: number; onCommit: (value: number) => void }) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    const normalized = draft.trim();
    const next = Number.parseFloat(normalized);
    if (normalized === '' || normalized === '-' || !Number.isFinite(next)) {
      setDraft(String(value));
      return;
    }
    onCommit(next);
  };

  return <input type="text" inputMode="decimal" value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={commit} onKeyDown={(event) => {
    if (event.key === 'Enter') event.currentTarget.blur();
  }} />;
}

function TermsStep({ quote, ruleResults, ruleHistoryUnknown, onPatchQuote, tradeTerms, paymentTerms }: { quote: Quote; ruleResults: RuleEvaluationSnapshot['results']; ruleHistoryUnknown: boolean; onPatchQuote: (patch: Partial<Quote>) => void; tradeTerms: TradeTerm[]; paymentTerms: string[] }) {
  const selectedConditionTemplate = quotationConditionTemplates.find(
    (template) => template.value === quote.quotationCondition,
  )?.id ?? 'custom';

  return (
    <div className="step-content">
      <div className="step-title"><div><span>03</span><h2>价格与条款</h2></div><p>确认交易条件、运费和折扣；本机规则结果会在此实时更新。</p></div>
      <div className="terms-layout">
        <div className="guided-form-grid terms-form">
          <label>贸易条款<select value={quote.tradeTerm} onChange={(event) => onPatchQuote({ tradeTerm: event.target.value as TradeTerm })}><option value="">请选择贸易条款</option>{quote.tradeTerm && !tradeTerms.includes(quote.tradeTerm) ? <option value={quote.tradeTerm}>{quote.tradeTerm} · 旧报价识别</option> : null}{tradeTerms.map((term) => <option key={term}>{term}</option>)}</select></label>
          <label>报价有效期至<input type="date" value={quote.validUntil} onChange={(event) => onPatchQuote({ validUntil: event.target.value })} /></label>
          <label className="field-wide">付款方式<select value={quote.paymentTerm} onChange={(event) => onPatchQuote({ paymentTerm: event.target.value })}><option value="">请选择付款方式</option>{quote.paymentTerm && !paymentTerms.includes(quote.paymentTerm) ? <option value={quote.paymentTerm}>{quote.paymentTerm} · 旧报价识别</option> : null}{paymentTerms.map((term) => <option key={term} value={term}>{paymentTermLabels[term] ?? term}</option>)}</select></label>
          <label className="field-wide">生产 / 交货周期<input value={quote.productionLeadTime ?? ''} placeholder="例如：收到定金并确认订单后 15-20 天" onChange={(event) => onPatchQuote({ productionLeadTime: event.target.value })} /></label>
          <div className="terms-money-row field-full">
            <label>运费<input type="number" min="0" step="0.01" value={quote.freight} onChange={(event) => onPatchQuote({ freight: toNumber(event.target.value) })} /><small className="field-hint" aria-hidden="true">&nbsp;</small></label>
            <label>折扣<DiscountInput value={quote.discount} onCommit={(discount) => onPatchQuote({ discount })} /><small className="field-hint">折扣请输入负数，例如 −100</small></label>
          </div>
          <div className="condition-editor field-full">
            <label>常用报价条件<select value={selectedConditionTemplate} onChange={(event) => {
              const template = quotationConditionTemplates.find((item) => item.id === event.target.value);
              if (template) onPatchQuote({ quotationCondition: template.value });
            }}><option value="custom">自定义 / 未选择</option>{quotationConditionTemplates.map((template) => <option key={template.id} value={template.id}>{template.label}</option>)}</select><small className="field-hint">选择后会自动填入右侧，可继续修改</small></label>
            <label>报价条件（客户可见）<textarea value={quote.quotationCondition ?? ''} placeholder="填写价格适用范围、规格或数量变化后的处理方式等" onChange={(event) => onPatchQuote({ quotationCondition: event.target.value })} /></label>
          </div>
          <label className="field-full">补充备注（客户可见）<textarea value={quote.remark} placeholder="填写交货地点、包装、其他说明等" onChange={(event) => onPatchQuote({ remark: event.target.value })} /></label>
        </div>
        <aside className="guided-summary"><div><span>产品小计</span><strong>{money(subtotal(quote), quote.profileSnapshot.currency)}</strong></div><div><span>运费</span><strong>{money(quote.freight, quote.profileSnapshot.currency)}</strong></div><div><span>折扣</span><strong>{money(quote.discount, quote.profileSnapshot.currency)}</strong></div><div className="grand"><span>报价总额</span><strong>{money(total(quote), quote.profileSnapshot.currency)}</strong></div></aside>
      </div>
      <RuleEvaluationList results={ruleResults} historyUnknown={ruleHistoryUnknown} />
    </div>
  );
}

function RuleEvaluationList({ results, historyUnknown }: { results: RuleEvaluationSnapshot['results']; historyUnknown?: boolean }) {
  if (historyUnknown) {
    return <div className="review-list"><div className="review-item warning"><CircleAlert size={16} /><div><strong>历史规则未知</strong><span>该报价在 M2 规则快照启用前已提交，不能据当前规则宣称其已检查通过。</span></div></div></div>;
  }
  if (!results.length) {
    return <div className="review-list"><div className="review-item success"><Check size={16} /><div><strong>检查通过</strong><span>没有发现需要处理的价格或条款问题。</span></div></div></div>;
  }
  return <div className="review-list">
    {results.map((result) => {
      const label = result.effect === 'block'
        ? '阻断提交'
        : result.effect === 'require_review'
          ? '需内部复核'
          : result.source === 'system' ? '系统校验' : '规则提示';
      const tone = result.effect === 'block' ? 'critical' : result.severity === 'info' ? 'info' : 'warning';
      return <div className={`review-item ${tone}`} key={result.id}><CircleAlert size={16} /><div><strong>{label} · {result.title}</strong><span>{result.body}</span></div></div>;
    })}
  </div>;
}

function ConfirmStep({ quote, customer, language, review, blocking, ruleHistoryUnknown, onLanguageChange, onPrint }: { quote: Quote; customer: Customer; language: QuoteLanguage; review: RuleEvaluationSnapshot['results']; blocking: RuleEvaluationSnapshot['results']; ruleHistoryUnknown: boolean; onLanguageChange: (language: QuoteLanguage) => void; onPrint: () => void }) {
  return (
    <div className="step-content confirm-step">
      <div className="step-title"><div><span>04</span><h2>确认并提交</h2></div><p>核对摘要与客户版 PI，提交后报价状态会自动更新。</p></div>
      <div className="confirmation-summary"><div><span>客户</span><strong>{customer.company || customer.contact}</strong></div><div><span>明细</span><strong>{quote.lines.length} 项</strong></div><div><span>贸易条款</span><strong>{quote.tradeTerm}</strong></div><div><span>报价总额</span><strong>{money(total(quote), quote.profileSnapshot.currency)}</strong></div></div>
      {quote.submittedAt ? <div className="approval-banner success"><Check size={18} /><div><strong>当前版本已提交并保存</strong><span>{new Date(quote.submittedAt).toLocaleString('zh-CN')} · 操作人 {quote.submittedBy}</span></div></div> : null}
      {!quote.submittedAt && quote.submissionHistory?.length ? <div className="approval-banner resubmit"><CircleAlert size={18} /><div><strong>提交后内容已发生修改</strong><span>当前状态已恢复为草稿，请核对后重新提交。</span></div></div> : null}
      {ruleHistoryUnknown ? <div className="approval-banner resubmit"><CircleAlert size={18} /><div><strong>历史规则未知</strong><span>该报价没有保存规则快照，不能按当前规则回溯判定；重新编辑并提交后才会生成新快照。</span></div></div> : blocking.length ? <div className="approval-banner"><CircleAlert size={18} /><div><strong>当前报价不能提交</strong><span>{blocking.map((result) => result.title).join('；')}</span></div></div> : review.length ? <div className="approval-banner"><CircleAlert size={18} /><div><strong>本报价会标记为需内部复核</strong><span>{review.map((result) => result.title).join('；')}。M2 只在本机记录该标记，不会发起经理审批。</span></div></div> : <div className="approval-banner success"><Check size={18} /><div><strong>报价检查通过</strong><span>提交后状态将更新为“可发送”。</span></div></div>}
      <div className="confirm-preview"><PiPreview quote={quote} customer={customer} language={language} onLanguageChange={onLanguageChange} onPrint={onPrint} /></div>
    </div>
  );
}
