import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ImagePlus, Plus, Trash2 } from 'lucide-react';
import type { Product, Quote, QuoteLine } from '../types';
import { imageFileFromClipboard, imageFileToQuoteImage } from '../utils/media';
import { imagePatch, lineImages } from '../utils/lineImages';
import { lineAmount, money, subtotal } from '../utils/calculations';
import { StoredMediaImage } from './StoredMediaImage';
import '../editor-entry.css';

export function ProductLinesEditor({quote,products,onAddProduct,onAddCustomLine,onUpdateLine,onMoveLine,onRemoveLine,showChineseDescription,readOnly=false,isActive=true}:{isActive?:boolean;readOnly?:boolean;quote:Quote;products:Product[];onAddProduct:(id:string)=>void;onAddCustomLine:()=>void;onUpdateLine:(id:string,patch:Partial<QuoteLine>)=>void;onMoveLine:(id:string,d:'up'|'down')=>void;onRemoveLine:(id:string)=>void;showChineseDescription:boolean}) {
  const [page,setPage]=useState(1),[product,setProduct]=useState(''),[active,setActive]=useState(''),[notice,setNotice]=useState(''),[pending,setPending]=useState('');
  const pages=Math.max(1,Math.ceil(quote.lines.length/10)),previousLength=useRef(quote.lines.length),lastQuote=useRef(quote.id);
  useEffect(()=>{if(lastQuote.current!==quote.id){setPage(1);lastQuote.current=quote.id;}else if(quote.lines.length>previousLength.current)setPage(pages);else setPage(p=>Math.min(p,pages));previousLength.current=quote.lines.length;},[quote.id,quote.lines.length,pages]);
  const busyRef=useRef(false);
  const attach=async(id:string,files:File[])=>{if(readOnly||!isActive||!files.length||busyRef.current)return;busyRef.current=true;setPending(id);try{
    const line=quote.lines.find(l=>l.id===id);if(!line)return;
    const refs=[];for(const f of files)refs.push(await imageFileToQuoteImage(f));
    onUpdateLine(id,imagePatch([...lineImages(line),...refs]));setNotice(`已插入 ${refs.length} 张图片，原图保存在本机。`);
  }catch(e){setNotice(e instanceof Error?e.message:'图片插入失败');}finally{busyRef.current=false;setPending('');}};
  useEffect(()=>{if(!isActive)return;const paste=(e:ClipboardEvent)=>{if(!e.clipboardData||!active)return;const file=imageFileFromClipboard(e.clipboardData.items);if(file){e.preventDefault();void attach(active,[file]);}};window.addEventListener('paste',paste);return()=>window.removeEventListener('paste',paste);},[active,quote.lines,readOnly,isActive]);
  const goToPage=(next:number)=>{setPage(next);document.getElementById('quote-products')?.scrollIntoView({block:'start'});};
  return <section id="quote-products" className="v2-section product-lines-editor">
    <header className="section-heading"><div><span className="section-number">02</span><h2>产品与报价</h2><span className="count-badge">{quote.lines.length} 项</span></div><div className="product-page-tools"><span>第 {page} / {pages} 页</span><button type="button" className="button compact ghost" disabled={page<=1} onClick={()=>goToPage(page-1)}>上一页</button><button type="button" className="button compact ghost" disabled={page>=pages} onClick={()=>goToPage(page+1)}>下一页</button></div></header>
    <fieldset className="product-add" disabled={readOnly}><select aria-label="选择产品" value={product} onChange={e=>setProduct(e.target.value)}><option value="">从产品库选择…</option>{products.map(p=><option key={p.id} value={p.id}>{p.nameZh || p.name} · {p.specification}</option>)}</select><button type="button" className="button compact" disabled={!product} onClick={()=>onAddProduct(product)}><Plus size={15}/>添加</button><button type="button" className="button compact ghost" onClick={onAddCustomLine}>自定义产品</button></fieldset>
    {!quote.lines.length?<div className="table-empty"><ImagePlus size={24}/><strong>添加第一个产品</strong><span>每项可插入多张图片，填写完整规格和价格。</span></div>:null}
    {quote.lines.slice((page-1)*10,page*10).map((line,local)=>{const index=(page-1)*10+local,imgs=lineImages(line);return <fieldset disabled={readOnly} className={`product-line-card ${active===line.id?'selected':''}`} key={line.id} onFocusCapture={()=>setActive(line.id)} onClick={()=>setActive(line.id)}>
      <div className="product-line-top"><span>产品 {String(index+1).padStart(2,'0')}</span><span className="product-line-context">{line.descriptionZh || "产品资料"}</span><div className="product-line-actions"><button type="button" className="icon-button" aria-label={`上移第 ${index+1} 项`} disabled={index===0} onClick={()=>onMoveLine(line.id,'up')}><ArrowUp size={14}/></button><button type="button" className="icon-button" aria-label={`下移第 ${index+1} 项`} disabled={index===quote.lines.length-1} onClick={()=>onMoveLine(line.id,'down')}><ArrowDown size={14}/></button><button type="button" className="icon-button danger" aria-label={`删除第 ${index+1} 项`} onClick={()=>onRemoveLine(line.id)}><Trash2 size={14}/></button></div></div>
      <div className="product-detail-grid"><div className="product-detail-fields">
      <label>英文产品名称<textarea rows={1} className="line-name" aria-label={`第 ${index+1} 项英文产品名称`} value={line.description} onChange={e=>onUpdateLine(line.id,{description:e.target.value})}/></label>
      {showChineseDescription?<label>中文备注名称<input aria-label={`第 ${index+1} 项中文名称`} value={line.descriptionZh} onChange={e=>onUpdateLine(line.id,{descriptionZh:e.target.value})}/></label>:null}
      <label>规格 / 材质 / 颜色<textarea aria-label={`第 ${index+1} 项规格`} rows={Math.min(12,Math.max(2,line.specification.split('\n').length))} value={line.specification} onChange={e=>onUpdateLine(line.id,{specification:e.target.value})}/></label>
      </div><div className="product-detail-media"><span className="product-field-title">产品图片</span>
      <div className="image-tray" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void attach(line.id,Array.from(e.dataTransfer.files));}}>
        {imgs.map((img,i)=><div className="image-tile" key={`${img.mediaId ?? img.fileName}-${i}`}><StoredMediaImage image={img} alt={`${line.description} 图片 ${i+1}`}/><button type="button" disabled={Boolean(pending)} aria-label={`移除第 ${index+1} 项图片 ${i+1}`} onClick={()=>onUpdateLine(line.id,imagePatch(imgs.filter((_,n)=>n!==i)))}><Trash2 size={12}/></button><span>{i+1}</span></div>)}
        <label className="image-add"><input type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={Boolean(pending)} aria-label={`第 ${index+1} 项插入图片`} onChange={e=>{void attach(line.id,Array.from(e.target.files??[]));e.target.value='';}}/><ImagePlus size={22}/><span>{pending===line.id?'读取中…':'插入图片'}</span></label>
      </div><small className="image-help">拖入图片，或点击此项后粘贴 · PNG / JPG / WebP · 可多图</small></div></div>
      <div className="product-numbers product-pricing"><label>数量<input aria-label={`第 ${index+1} 项数量`} type="number" min="0" value={line.quantity} onChange={e=>onUpdateLine(line.id,{quantity:Number(e.target.value)||0})}/></label><label>单位<input aria-label={`第 ${index+1} 项单位`} value={line.unit} onChange={e=>onUpdateLine(line.id,{unit:e.target.value})}/></label><label>单价 · {quote.profileSnapshot.currency}<input aria-label={`第 ${index+1} 项单价`} type="number" min="0" step="0.01" value={line.unitPrice} onChange={e=>onUpdateLine(line.id,{unitPrice:Number(e.target.value)||0})}/></label><div className="product-line-amount"><span>本项金额 · {quote.profileSnapshot.currency}</span><output aria-label={`第 ${index+1} 项金额`} aria-live="polite">{money(lineAmount(line),quote.profileSnapshot.currency)}</output><small>{line.quantity} {line.unit} × {money(line.unitPrice,quote.profileSnapshot.currency)} / {line.unit || "单位"}</small></div></div>
    </fieldset>;})}
    {notice?<p className="local-notice" role="status">{notice}</p>:null}
    <footer className="editor-pagination"><span>每页 10 项 · 共 {quote.lines.length} 项</span><button type="button" className="icon-button" aria-label="上一产品页" disabled={page<=1} onClick={()=>goToPage(page-1)}><ChevronLeft size={17}/></button><label>第 <input aria-label="产品页码" type="number" min="1" max={pages} value={page} onChange={e=>goToPage(Math.max(1,Math.min(pages,Number(e.target.value)||1)))}/> / {pages} 页</label><button type="button" className="icon-button" aria-label="下一产品页" disabled={page>=pages} onClick={()=>goToPage(page+1)}><ChevronRight size={17}/></button></footer>
    <div className="line-footer"><span>全部产品小计</span><strong>{money(subtotal(quote),quote.profileSnapshot.currency)}</strong></div>
  </section>;
}
