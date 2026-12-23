import { useEffect,useState } from 'react';
import { ChevronLeft,ChevronRight } from 'lucide-react';
import type { CommercialInvoiceLine,PackingLine,ShippingDocument } from '../types';
import { lineAmount,money } from '../utils/calculations';
import { packingLineCbm } from '../utils/documentWorkflow';
import { lineImages } from '../utils/lineImages';
import { StoredMediaImage } from './StoredMediaImage';
import { packingProductName } from '../utils/packingDescription';

export function patchShipmentLine(s:ShippingDocument,id:string,patch:Partial<CommercialInvoiceLine>):Partial<ShippingDocument> {
  const index=s.ciLines.findIndex(l=>l.id===id),line=s.ciLines[index];if(!line)return {};
  const key=line.sourceLineId ?? s.packingLines[index]?.sourceLineId;
  const shared:Partial<PackingLine>={};
  for(const name of ['quantity','unit','description','descriptionZh','specification'] as const)if(patch[name]!==undefined)(shared as any)[name]=patch[name];
  return {ciLines:s.ciLines.map(l=>l.id===id?{...l,...patch}:l),packingLines:s.packingLines.map(l=>key&&l.sourceLineId===key?{...l,...shared}:l)};
}
export function ShipmentLinesEditor({document:s,kind,onPatch}:{document:ShippingDocument;kind:'ci'|'packing';onPatch:(p:Partial<ShippingDocument>)=>void}) {
  const [page,setPage]=useState(1),pages=Math.max(1,Math.ceil((kind==='ci'?s.ciLines:s.packingLines).length/10));
  useEffect(()=>setPage(1),[kind,s.id]);useEffect(()=>setPage(p=>Math.min(p,pages)),[pages]);
  const ci=(id:string,p:Partial<CommercialInvoiceLine>)=>onPatch(patchShipmentLine(s,id,p));
  const pl=(id:string,p:Partial<PackingLine>)=>onPatch({packingLines:s.packingLines.map(l=>l.id===id?{...l,...p}:l)});
  const number=(v:string)=>v.trim()===''?undefined:Number(v);
  return <div className="shipment-lines">
    <p className="local-notice">实际出货数量、单位和规格在 CI 中维护，自动同步到本组装箱单。原 PI 保留确认时的内容。</p>
    {kind==='ci'?s.ciLines.slice((page-1)*10,page*10).map((l,i)=><article className="product-line-card" key={l.id}>
      <div className="product-line-top"><span>ITEM {String((page-1)*10+i+1).padStart(2,'0')}</span><strong>{money(lineAmount(l),s.currency)}</strong></div>
      <label>英文产品描述<textarea aria-label={`出货产品 ${i+1} 名称`} value={l.description} onChange={e=>ci(l.id,{description:e.target.value})}/></label>
      <label>中文产品名称<textarea aria-label={`出货产品 ${i+1} 中文名称`} value={l.descriptionZh ?? ''} onChange={e=>ci(l.id,{descriptionZh:e.target.value})}/></label>
      <label>规格<textarea value={l.specification} onChange={e=>ci(l.id,{specification:e.target.value})}/></label>
      <div className="product-numbers"><label>实际出货数量<input aria-label={`出货产品 ${i+1} 数量`} type="number" min="0" value={l.quantity} onChange={e=>ci(l.id,{quantity:Number(e.target.value)||0})}/></label><label>单位<input value={l.unit} onChange={e=>ci(l.id,{unit:e.target.value})}/></label><label>单价 · {s.currency}<input type="number" min="0" step="0.01" value={l.unitPrice} onChange={e=>ci(l.id,{unitPrice:Number(e.target.value)||0})}/></label></div>
      <div className="product-numbers"><label>HS 编码<input value={l.hsCode} onChange={e=>ci(l.id,{hsCode:e.target.value})}/></label><label>原产地<input value={l.origin} onChange={e=>ci(l.id,{origin:e.target.value})}/></label><label>备注<input value={l.remark} onChange={e=>ci(l.id,{remark:e.target.value})}/></label></div>
      {lineImages(l).length?<div className="image-tray">{lineImages(l).map((img,j)=><div className="image-tile" key={j}><StoredMediaImage image={img} alt={`${l.description} ${j+1}`}/></div>)}</div>:null}
    </article>):s.packingLines.slice((page-1)*10,page*10).map((l,i)=><article className="product-line-card" key={l.id}>
      <div className="product-line-top"><span>ITEM {String((page-1)*10+i+1).padStart(2,'0')}</span><strong>{l.quantity} {l.unit}</strong></div><h3 className="preserve-text">{packingProductName(l)}</h3><p className="preserve-text">{l.specification}</p>
      <div className="shipping-form-grid">
        <label className="field-wide">材质说明（英文）<textarea aria-label={`包装产品 ${(page-1)*10+i+1} 英文材质`} value={l.material ?? ''} placeholder="填写实际材质；未确认的部分请注明待确认" onChange={e=>pl(l.id,{material:e.target.value})}/></label>
        <label className="field-wide">材质说明（中文）<textarea aria-label={`包装产品 ${(page-1)*10+i+1} 中文材质`} value={l.materialZh ?? ''} placeholder="填写对应中文，保留比例及待确认说明" onChange={e=>pl(l.id,{materialZh:e.target.value})}/></label>
      </div>
      <div className="packing-input-grid"><label>箱号<input value={l.cartonNo} onChange={e=>pl(l.id,{cartonNo:e.target.value})}/></label><label>包装类型<input value={l.packageType} onChange={e=>pl(l.id,{packageType:e.target.value})}/></label><label>包装件数<input aria-label={`包装产品 ${i+1} 件数`} type="number" min="0" value={l.packages ?? ''} onChange={e=>pl(l.id,{packages:number(e.target.value)})}/></label><label>每箱数量<input type="number" min="0" value={l.quantityPerPackage ?? ''} onChange={e=>pl(l.id,{quantityPerPackage:number(e.target.value)})}/></label>
      {([['lengthCm','长 / cm'],['widthCm','宽 / cm'],['heightCm','高 / cm'],['netWeightPerPackageKg','每箱净重 / kg'],['grossWeightPerPackageKg','每箱毛重 / kg']] as const).map(([key,label])=><label key={key}>{label}<input aria-label={`包装产品 ${i+1} ${label}`} type="number" min="0" step="0.01" value={l[key] ?? ''} onChange={e=>pl(l.id,{[key]:number(e.target.value)})}/></label>)}
      </div><div className="packing-line-totals">单箱 {packingLineCbm(l).toFixed(3)} m³ · 合计 {((l.packages ?? 0)*packingLineCbm(l)).toFixed(3)} m³ · 毛重 {((l.packages ?? 0)*(l.grossWeightPerPackageKg ?? 0)).toFixed(2)} kg</div>
      {l.packages!==undefined&&l.quantityPerPackage!==undefined&&Math.abs(l.packages*l.quantityPerPackage-l.quantity)>0.00001?<p className="output-notice error">包装件数 × 每箱数量与实际出货数量不一致，请核对。</p>:null}
    </article>)}
    <div className="editor-pagination"><span>每页 10 项</span><button type="button" className="icon-button" aria-label="上一出货产品页" disabled={page===1} onClick={()=>setPage(page-1)}><ChevronLeft size={16}/></button><label>第 <input aria-label="出货产品页码" type="number" min="1" max={pages} value={page} onChange={e=>setPage(Math.max(1,Math.min(pages,Number(e.target.value)||1)))}/> / {pages} 页</label><button type="button" className="icon-button" aria-label="下一出货产品页" disabled={page===pages} onClick={()=>setPage(page+1)}><ChevronRight size={16}/></button></div>
  </div>;
}
