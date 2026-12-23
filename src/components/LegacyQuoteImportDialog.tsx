import { FileSearch, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  LegacyBuyerDraft,
  LegacyProductDraft,
  LegacyProductField,
  LegacyTermsDraft,
  LegacyWorkbookAnalysis,
} from '../types';
import { parseLegacyNumber, productsFromLegacyMapping } from '../utils/legacyQuoteImporter';

export interface ConfirmedLegacyQuoteImport {
  fileName: string;
  sheetName: string;
  buyer: LegacyBuyerDraft;
  terms: LegacyTermsDraft;
  products: LegacyProductDraft[];
}

const productFieldLabels: Record<LegacyProductField, string> = {
  description: '产品描述',
  specification: '规格',
  quantity: '数量',
  unit: '单位',
  unitPrice: '单价',
};

const productFields = Object.keys(productFieldLabels) as LegacyProductField[];

export function LegacyQuoteImportDialog({
  analysis,
  onClose,
  onConfirm,
}: {
  analysis: LegacyWorkbookAnalysis;
  onClose: () => void;
  onConfirm: (result: ConfirmedLegacyQuoteImport) => void;
}) {
  const [sheetIndex, setSheetIndex] = useState(analysis.recommendedSheetIndex);
  const initialSheet = analysis.sheets[analysis.recommendedSheetIndex];
  const [headerRowIndex, setHeaderRowIndex] = useState(initialSheet.headerRowIndex);
  const [mapping, setMapping] = useState(initialSheet.mapping);
  const [buyer, setBuyer] = useState(initialSheet.buyer);
  const [terms, setTerms] = useState(initialSheet.terms);
  const [products, setProducts] = useState(initialSheet.products);
  const [error, setError] = useState('');
  const sheet = analysis.sheets[sheetIndex];
  const columns = useMemo(() => {
    const row = sheet.matrix[headerRowIndex] ?? [];
    const width = Math.max(row.length, ...sheet.matrix.slice(headerRowIndex + 1, headerRowIndex + 20).map((item) => item.length));
    return Array.from({ length: Number.isFinite(width) ? width : 0 }, (_, index) => ({ index, label: row[index] || `第 ${index + 1} 列` }));
  }, [headerRowIndex, sheet]);

  const chooseSheet = (nextIndex: number) => {
    const next = analysis.sheets[nextIndex];
    setSheetIndex(nextIndex);
    setHeaderRowIndex(next.headerRowIndex);
    setMapping(next.mapping);
    setBuyer(next.buyer);
    setTerms(next.terms);
    setProducts(next.products);
    setError('');
  };

  const rebuildProducts = (nextMapping = mapping, nextHeader = headerRowIndex) => {
    setProducts(productsFromLegacyMapping(sheet.matrix, nextHeader, nextMapping));
    setError('');
  };

  const changeMapping = (field: LegacyProductField, column: number) => {
    const next = { ...mapping, [field]: column };
    setMapping(next);
    rebuildProducts(next);
  };

  const updateProduct = (id: string, patch: Partial<LegacyProductDraft>) =>
    setProducts((current) => current.map((product) => product.id === id ? { ...product, ...patch } : product));

  const confirm = () => {
    if (!buyer.company.trim() && !buyer.contact.trim()) {
      setError('请补充买方公司或联系人。');
      return;
    }
    if (!products.length) {
      setError('至少需要一条产品明细。');
      return;
    }
    const invalid = products.find((product) =>
      !product.description.trim()
      || !Number.isFinite(parseLegacyNumber(product.quantity))
      || parseLegacyNumber(product.quantity) <= 0
      || !Number.isFinite(parseLegacyNumber(product.unitPrice))
      || parseLegacyNumber(product.unitPrice) < 0
    );
    if (invalid) {
      setError(`第 ${invalid.sourceRow} 行产品的描述、数量或单价需要修正。`);
      return;
    }
    onConfirm({ fileName: analysis.fileName, sheetName: sheet.name, buyer, terms, products });
  };

  return (
    <div className="dialog-layer legacy-import-layer" role="presentation">
      <button className="dialog-backdrop" type="button" aria-label="关闭" onClick={onClose} />
      <section className="legacy-import-dialog" role="dialog" aria-modal="true" aria-label="识别旧报价 Excel">
        <header><div><FileSearch size={23} /><div><h2>识别旧报价 Excel</h2><p>{analysis.fileName} · 请确认识别结果后再生成草稿</p></div></div><button className="icon-button" type="button" title="关闭" onClick={onClose}><X size={18} /></button></header>

        <div className="legacy-import-toolbar">
          <label>来源工作表<select value={sheetIndex} onChange={(event) => chooseSheet(Number(event.target.value))}>{analysis.sheets.map((item, index) => <option key={item.name} value={index}>{item.name}{index === analysis.recommendedSheetIndex ? ' · 推荐' : ''}</option>)}</select></label>
          <label>表头所在行<input type="number" min="1" max={sheet.matrix.length} value={headerRowIndex + 1} onChange={(event) => {
            const next = Math.max(0, Number(event.target.value) - 1);
            setHeaderRowIndex(next);
            rebuildProducts(mapping, next);
          }} /></label>
          <span className={sheet.issues.length ? 'recognition-status warning' : 'recognition-status success'}>{sheet.issues.length ? `${sheet.issues.length} 项需要确认` : '自动识别完成'}</span>
        </div>

        <div className="legacy-import-body">
          <section className="legacy-import-section">
            <div className="step-title"><div><span>01</span><h3>买方信息</h3></div><p>未识别内容保持空白，可直接补充。</p></div>
            <div className="legacy-form-grid">
              <label>买方公司 / 姓名 *<input dir="auto" value={buyer.company} onChange={(event) => setBuyer({ ...buyer, company: event.target.value })} /></label>
              <label>国家 / 地区<input dir="auto" value={buyer.country} onChange={(event) => setBuyer({ ...buyer, country: event.target.value })} /></label>
              <label>联系人<input dir="auto" value={buyer.contact} onChange={(event) => setBuyer({ ...buyer, contact: event.target.value })} /></label>
              <label>邮箱<input dir="auto" value={buyer.email} onChange={(event) => setBuyer({ ...buyer, email: event.target.value })} /></label>
              <label>电话<input dir="auto" value={buyer.phone} onChange={(event) => setBuyer({ ...buyer, phone: event.target.value })} /></label>
              <label>地址<input dir="auto" value={buyer.address} onChange={(event) => setBuyer({ ...buyer, address: event.target.value })} /></label>
            </div>
          </section>

          <section className="legacy-import-section">
            <div className="step-title"><div><span>02</span><h3>报价条款</h3></div><p>旧卖方抬头、Logo 和银行资料不会导入。</p></div>
            <div className="legacy-form-grid">
              <label>贸易条款<input dir="auto" value={terms.tradeTerm} onChange={(event) => setTerms({ ...terms, tradeTerm: event.target.value })} /></label>
              <label>付款方式<input dir="auto" value={terms.paymentTerm} onChange={(event) => setTerms({ ...terms, paymentTerm: event.target.value })} /></label>
              <label>币种<input value={terms.currency} onChange={(event) => setTerms({ ...terms, currency: event.target.value.toUpperCase() })} /></label>
              <label>有效期<input type="date" value={terms.validUntil} onChange={(event) => setTerms({ ...terms, validUntil: event.target.value })} /></label>
              <label>运费<input dir="auto" value={terms.freight} onChange={(event) => setTerms({ ...terms, freight: event.target.value })} /></label>
              <label>折扣<input dir="auto" value={terms.discount} onChange={(event) => setTerms({ ...terms, discount: event.target.value })} /></label>
              <label className="field-wide">生产 / 交货周期<input dir="auto" value={terms.productionLeadTime} onChange={(event) => setTerms({ ...terms, productionLeadTime: event.target.value })} /></label>
              <label className="field-wide">报价条件<textarea dir="auto" value={terms.quotationCondition} onChange={(event) => setTerms({ ...terms, quotationCondition: event.target.value })} /></label>
              <label className="field-wide">备注<textarea dir="auto" value={terms.remark} onChange={(event) => setTerms({ ...terms, remark: event.target.value })} /></label>
              <label>旧报价编号（仅参考）<input dir="auto" value={terms.sourceQuoteNo} onChange={(event) => setTerms({ ...terms, sourceQuoteNo: event.target.value })} /></label>
              <label>旧报价日期（仅参考）<input dir="auto" value={terms.sourceDate} onChange={(event) => setTerms({ ...terms, sourceDate: event.target.value })} /></label>
            </div>
          </section>

          <section className="legacy-import-section legacy-products-section">
            <div className="step-title"><div><span>03</span><h3>产品明细</h3></div><button className="button compact ghost" type="button" onClick={() => setProducts((current) => [...current, { id: `manual-${Date.now()}`, description: '', specification: '', quantity: '1', unit: 'PCS', unitPrice: '0', sourceRow: 0 }])}><Plus size={15} />添加产品行</button></div>
            <div className="legacy-column-mapping">{productFields.map((field) => <label key={field}>{productFieldLabels[field]}<select value={mapping[field]} onChange={(event) => changeMapping(field, Number(event.target.value))}><option value={-1}>未映射</option>{columns.map((column) => <option key={column.index} value={column.index}>{column.label} · 第 {column.index + 1} 列</option>)}</select></label>)}</div>
            <div className="table-scroll"><table className="legacy-products-table"><thead><tr><th>来源行</th><th>产品描述 *</th><th>规格</th><th>数量 *</th><th>单位</th><th>单价 *</th><th aria-label="操作" /></tr></thead><tbody>{products.map((product) => <tr key={product.id}><td>{product.sourceRow || '新增'}</td><td><input dir="auto" value={product.description} onChange={(event) => updateProduct(product.id, { description: event.target.value })} /></td><td><input dir="auto" value={product.specification} onChange={(event) => updateProduct(product.id, { specification: event.target.value })} /></td><td><input dir="auto" value={product.quantity} onChange={(event) => updateProduct(product.id, { quantity: event.target.value })} /></td><td><input dir="auto" value={product.unit} onChange={(event) => updateProduct(product.id, { unit: event.target.value })} /></td><td><input dir="auto" value={product.unitPrice} onChange={(event) => updateProduct(product.id, { unitPrice: event.target.value })} /></td><td><button className="icon-button danger" type="button" title="删除行" onClick={() => setProducts((current) => current.filter((item) => item.id !== product.id))}><Trash2 size={15} /></button></td></tr>)}</tbody></table></div>
          </section>
        </div>

        {error ? <p className="form-error legacy-import-error" role="alert">{error}</p> : null}
        <footer><div><strong>{products.length}</strong> 条自定义报价项</div><div><button className="button ghost" type="button" onClick={onClose}>取消</button><button className="button primary" type="button" onClick={confirm}>确认生成草稿</button></div></footer>
      </section>
    </div>
  );
}
