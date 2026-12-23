import { DocumentOutput } from './DocumentOutput';
import { DocumentWorkspace } from './DocumentWorkspace';
import { ShipmentLinesEditor } from './ShipmentLinesEditor';
import { quoteDocument, shipmentDocument } from '../utils/documentModel';
import {
  ArrowLeft,
  Check,
  CircleAlert,
  FileSpreadsheet,
  PackageCheck,
  ReceiptText,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  CommercialInvoiceLine,
  PackingLine,
  Quote,
  ShippingDocument,
  ShippingDocumentStatus,
} from '../types';
import { lineAmount, money } from '../utils/calculations';
import { packingLineCbm, shippingTotals, shippingValidation } from '../utils/documentWorkflow';

interface ShippingDocumentsViewProps {
  document: ShippingDocument;
  pi: Quote;
  sourceBudget?: Quote;
  saveState: 'saving' | 'saved' | 'failed';
  onBackQuote: () => void;
  onPatch: (patch: Partial<ShippingDocument>) => void;
  onExport: () => void;
}

interface ShippingDocumentsIndexProps {
  documents: ShippingDocument[];
  quotes: Quote[];
  onOpen: (documentId: string) => void;
  onDelete: (document: ShippingDocument) => void;
}

const toOptionalNumber = (value: string) => {
  if (!value.trim()) return undefined;
  const next = Number.parseFloat(value);
  return Number.isFinite(next) ? next : undefined;
};

const statusLabels: Record<ShippingDocumentStatus, string> = {
  Draft: '草稿',
  Incomplete: '资料待补充',
  Ready: '可导出',
  Exported: '已导出',
};

export function ShippingDocumentsIndex({ documents, quotes, onOpen, onDelete }: ShippingDocumentsIndexProps) {
  return (
    <section className="library-panel shipping-index">
      <div className="library-header"><div><h1>出货文件</h1><p>集中管理已确认订单生成的商业发票 CI 与装箱单。</p></div><strong>{documents.length} 组文件</strong></div>
      {documents.length ? <div className="table-scroll"><table className="library-table"><thead><tr><th>客户</th><th>CI / 装箱单编号</th><th>来源 PI</th><th>状态</th><th>最后更新</th><th aria-label="操作" /></tr></thead><tbody>{documents.map((document) => {
        const pi = quotes.find((quote) => quote.id === document.sourcePiId);
        return <tr key={document.id}><td><strong>{document.customerSnapshot.company || document.customerSnapshot.contact}</strong><span>{document.customerSnapshot.country}</span></td><td><strong>{document.ciNo}</strong><span>{document.packingListNo}</span></td><td>{pi?.piNo || '来源 PI 已删除'}</td><td><span className={`shipping-status status-${document.status.toLowerCase()}`}>{statusLabels[document.status]}</span></td><td>{new Date(document.updatedAt).toLocaleString('zh-CN')}</td><td><div className="row-actions"><button className="button compact" type="button" onClick={() => onOpen(document.id)}>打开文件</button><button className="icon-button danger" type="button" title="移入回收站" onClick={() => onDelete(document)}><Trash2 size={15} /></button></div></td></tr>;
      })}</tbody></table></div> : <div className="table-empty"><PackageCheck size={28} /><strong>还没有出货文件</strong><span>请先打开已确认的 PI，然后生成 CI 与装箱单。</span></div>}
    </section>
  );
}

export function ShippingDocumentsView({
  document,
  pi,
  sourceBudget,
  saveState,
  onBackQuote,
  onPatch,
  onExport,
}: ShippingDocumentsViewProps) {
  const [tab, setTab] = useState<'ci' | 'packing'>('ci');
  const issues = useMemo(() => shippingValidation(document), [document]);
  const totals = useMemo(() => shippingTotals(document), [document]);
  const ciSubtotal = document.ciLines.reduce((sum, line) => sum + lineAmount(line), 0);
  const differences = document.ciLines.filter((line, index) => {
    const source = pi.lines[index];
    return !source || source.quantity !== line.quantity || source.unitPrice !== line.unitPrice;
  }).length;

  const updateCiLine = (lineId: string, patch: Partial<CommercialInvoiceLine>) => {
    onPatch({ ciLines: document.ciLines.map((line) => line.id === lineId ? { ...line, ...patch } : line) });
  };

  const updatePackingLine = (lineId: string, patch: Partial<PackingLine>) => {
    onPatch({ packingLines: document.packingLines.map((line) => line.id === lineId ? { ...line, ...patch } : line) });
  };

  const exportWorkbook = () => {
    if (document.packingLines.some((line) =>
      (line.grossWeightPerPackageKg || 0) < (line.netWeightPerPackageKg || 0)
    )) {
      window.alert('存在毛重小于净重的产品，请修正后再导出。');
      return;
    }
    onExport();
  };

  return (
    <div className="shipping-view">
      <header className="shipping-heading">
        <div>
          <button className="text-button shipping-back" type="button" onClick={onBackQuote}><ArrowLeft size={16} />返回 PI</button>
          <div className="quote-context"><span>{document.ciNo}</span><span className={`shipping-status status-${document.status.toLowerCase()}`}>{statusLabels[document.status]}</span><span className={`autosave-state ${saveState === 'failed' ? 'failed' : ''}`}>{saveState === 'saved' ? <Check size={13} /> : <CircleAlert size={13} />}{saveState === 'saved' ? '当前修改已保存在本机' : saveState === 'saving' ? '正在保存到本机…' : '本机保存失败，请先导出完整数据包'}</span></div>
          <h1>出货单证中心</h1>
          <p>{document.customerSnapshot.company || document.customerSnapshot.contact} · 负责人 {document.owner}</p>
        </div>
        <div className="shipping-actions">
          <label>文件状态<select value={document.status} onChange={(event) => onPatch({ status: event.target.value as ShippingDocumentStatus })}><option value="Incomplete">资料待补充</option><option value="Draft">草稿</option><option value="Ready">可导出</option><option value="Exported">已导出</option></select></label>

        </div>
      </header>

      <div className="document-chain">
        {sourceBudget ? <span>预算报价 {sourceBudget.quoteNo}</span> : null}<span>PI {pi.piNo}</span><strong>CI {document.ciNo} / PL {document.packingListNo}</strong>
      </div>

      {issues.length || differences ? (
        <div className="shipping-notices">
          {differences ? <div className="guided-notice warning"><CircleAlert size={17} /><div><strong>CI 与已确认 PI 存在 {differences} 项差异</strong><span>允许继续保存，正式导出前请复核最终数量和价格。</span></div></div> : null}
          {issues.length ? <div className="guided-notice warning"><CircleAlert size={17} /><div><strong>仍有 {issues.length} 项资料需要补充</strong><span>{issues.slice(0, 4).join('；')}</span></div></div> : null}
        </div>
      ) : <div className="guided-notice success"><Check size={17} /><div><strong>出货资料检查通过</strong><span>可以导出 CI 与装箱单供核对。</span></div></div>}

      <div className="shipping-tabs" role="group" aria-label="出货单证类型">
        <button aria-pressed={tab === 'ci'} className={tab === 'ci' ? 'active' : ''} type="button" onClick={() => setTab('ci')}><ReceiptText size={17} />商业发票 CI</button>
        <button aria-pressed={tab === 'packing'} className={tab === 'packing' ? 'active' : ''} type="button" onClick={() => setTab('packing')}><PackageCheck size={17} />装箱单</button>
      </div>

      <DocumentWorkspace key={document.id} summary={<><span>{tab==='ci'?'商业发票 CI':'装箱单'} · {document.ciLines.length} 项产品</span><strong>{tab==='ci'?money(ciSubtotal + document.freightOtherCharges + (document.discount ?? 0),document.currency):`${totals.packages} 件包装 · ${totals.cbm.toFixed(3)} m³`}</strong></>} editor={() => <div className="editor-column">
      {tab === 'ci' ? (
        <section className="shipping-panel">
          <div className="step-title"><div><span>CI</span><h2>商业发票信息</h2></div><p>自动带入已确认 PI，可按最终出货情况独立调整。</p></div>
          <div className="shipping-form-grid">
            <label>CI 编号<input value={document.ciNo} onChange={(event) => onPatch({ ciNo: event.target.value })} /></label>
            <label>发票日期<input type="date" value={document.date} onChange={(event) => onPatch({ date: event.target.value })} /></label>
            <label>销售合同号<input value={document.salesContractNo} onChange={(event) => onPatch({ salesContractNo: event.target.value })} /></label>
            <label>客户订单号<input value={document.orderNo} onChange={(event) => onPatch({ orderNo: event.target.value })} /></label>
            <label>装货港<input value={document.portOfLoading} onChange={(event) => onPatch({ portOfLoading: event.target.value })} /></label>
            <label>卸货港<input value={document.portOfDischarge} onChange={(event) => onPatch({ portOfDischarge: event.target.value })} /></label>
            <label>最终目的地<input value={document.finalDestination} onChange={(event) => onPatch({ finalDestination: event.target.value })} /></label>
            <label>运输方式<input value={document.shipmentMethod} placeholder="Sea / Air / Express" onChange={(event) => onPatch({ shipmentMethod: event.target.value })} /></label>
            <label>原产国<input value={document.countryOfOrigin} onChange={(event) => onPatch({ countryOfOrigin: event.target.value })} /></label>
            <label>币种<input value={document.currency} onChange={event=>onPatch({currency:event.target.value.toUpperCase()})}/></label>
            <label>贸易条款<input value={document.tradeTerm} onChange={event=>onPatch({tradeTerm:event.target.value as ShippingDocument['tradeTerm']})}/></label>
            <label className="field-wide">付款条款<input value={document.paymentTerm} onChange={event=>onPatch({paymentTerm:event.target.value})}/></label>
            <label>折扣 / 调整（折扣填负数）<input type="number" step="0.01" value={document.discount ?? 0} onChange={event=>onPatch({discount:Number(event.target.value)||0})}/></label>
            <label>其他费用<input type="number" step="0.01" value={document.freightOtherCharges} onChange={(event) => onPatch({ freightOtherCharges: Number(event.target.value) || 0 })} /></label>
            <label className="field-wide">收货人 / 公司<input value={document.consignee} onChange={(event) => onPatch({ consignee: event.target.value })} /></label>
            <label>收货联系人<input value={document.consigneeContact} onChange={(event) => onPatch({ consigneeContact: event.target.value })} /></label>
            <label>收货人邮箱 / 电话<input value={document.consigneeEmailTel} onChange={(event) => onPatch({ consigneeEmailTel: event.target.value })} /></label>
            <label className="field-full">收货地址<textarea value={document.consigneeAddress} onChange={(event) => onPatch({ consigneeAddress: event.target.value })} /></label>
          </div>
          <ShipmentLinesEditor document={document} kind="ci" onPatch={onPatch}/>
          <div className="shipping-total-strip"><div><span>产品小计</span><strong>{money(ciSubtotal, document.currency)}</strong></div><div><span>其他费用</span><strong>{money(document.freightOtherCharges, document.currency)}</strong></div><div><span>折扣</span><strong>{money(document.discount ?? 0, document.currency)}</strong></div><div className="grand"><span>CI 总额</span><strong>{money(ciSubtotal + document.freightOtherCharges + (document.discount ?? 0), document.currency)}</strong></div></div>
          <label className="shipping-notes-field">声明 / 备注<textarea value={document.declarationNotes} onChange={(event) => onPatch({ declarationNotes: event.target.value })} /></label>
        </section>
      ) : (
        <section className="shipping-panel">
          <div className="step-title"><div><span>PL</span><h2>装箱信息</h2></div><p>填写实际包装数据，系统自动计算重量和总体积。</p></div>
          <div className="shipping-form-grid">
            <label>装箱单编号<input value={document.packingListNo} onChange={(event) => onPatch({ packingListNo: event.target.value })} /></label>
            <label>柜号<input value={document.containerNo} onChange={(event) => onPatch({ containerNo: event.target.value })} /></label>
            <label>封条号<input value={document.sealNo} onChange={(event) => onPatch({ sealNo: event.target.value })} /></label>
            <label>船名 / 航班<input value={document.vesselFlight} onChange={(event) => onPatch({ vesselFlight: event.target.value })} /></label>
            <label>提单 / 运单号<input value={document.billNo} onChange={(event) => onPatch({ billNo: event.target.value })} /></label>
            <label>唛头<input value={document.shippingMarks} onChange={(event) => onPatch({ shippingMarks: event.target.value })} /></label>
            <label className="field-wide">包装方式<input value={document.packingMethod} onChange={(event) => onPatch({ packingMethod: event.target.value })} /></label>
          </div>
          <ShipmentLinesEditor document={document} kind="packing" onPatch={onPatch}/>
          <div className="packing-summary-grid"><div><span>总数量</span><strong>{totals.quantity}</strong></div><div><span>总包装件数</span><strong>{totals.packages}</strong></div><div><span>总净重</span><strong>{totals.netWeight.toFixed(2)} kg</strong></div><div><span>总毛重</span><strong>{totals.grossWeight.toFixed(2)} kg</strong></div><div><span>总 CBM</span><strong>{totals.cbm.toFixed(3)}</strong></div></div>
          <label className="shipping-notes-field">装箱备注<textarea value={document.packingNotes} onChange={(event) => onPatch({ packingNotes: event.target.value })} /></label>
        </section>
      )}
      </div>} preview={active => <DocumentOutput active={active} onExported={()=>onPatch({status:'Exported'})} document={shipmentDocument(document,pi,tab)} packageDocuments={[...(sourceBudget?[quoteDocument(sourceBudget,sourceBudget.customerSnapshot ?? document.customerSnapshot)]:[]),quoteDocument(pi,pi.customerSnapshot ?? document.customerSnapshot),shipmentDocument(document,pi,'ci'),shipmentDocument(document,pi,'packing')]}/>}/>
    </div>
  );
}
