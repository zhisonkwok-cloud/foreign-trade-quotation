import {useDocumentAppearance} from './AppearanceSettings';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, FileText, FolderOpen, LoaderCircle } from 'lucide-react';
import type { TradeDocument } from '../utils/documentModel';
import { renderExcel, renderPdf, renderWord } from '../utils/renderDocuments';
import { openExportFolder, safeFilename, saveExport } from '../utils/exportFiles';
import { isDesktopRuntime } from '../utils/desktopRuntime';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist';

export function ExportControls({document,packageDocuments,disabled=false,onExported}:{document:TradeDocument;packageDocuments?:TradeDocument[];disabled?:boolean;onExported?:()=>void}) {
  const appearance=useDocumentAppearance();
  document={...document,appearance};packageDocuments=packageDocuments?.map(d=>({...d,appearance}));
  const [format,setFormat]=useState('pdf'),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState(false);
  const download=async()=>{
    if(busy)return;setBusy(true);setNotice('');setError(false);
    try{
      let blob:Blob,name:string;
      if(format==='zip'){
        const {default:JSZip}=await import('jszip');const zip=new JSZip();
        const docs=packageDocuments ?? [document];
        for(const d of docs){zip.file(`${d.kind}-${safeFilename(d.number)}.pdf`,await renderPdf(d));zip.file(`${d.kind}-${safeFilename(d.number)}.docx`,await renderWord(d));}
        // A workbook per source avoids duplicate sheet names and keeps each document independently editable.
        for(const d of docs)zip.file(`${d.kind}-${safeFilename(d.number)}.xlsx`,await renderExcel([d]));
        zip.file('README.txt','Generated locally. Check shipment facts before issuing. PDF has fixed pagination; Word and Excel paginate according to the installed office software.\n');
        blob=await zip.generateAsync({type:'blob'});name=`Documents-${document.number}.zip`;
      }else{blob=format==='pdf'?await renderPdf(document):format==='docx'?await renderWord(document):await renderExcel([document]);name=`${document.kind}-${document.number}.${format}`;}
      const saved=await saveExport(blob,name);onExported?.();setNotice(isDesktopRuntime()?`已保存：${saved}`:`已下载 ${name}`);
    }catch(e){setError(true);setNotice(e instanceof Error?e.message:'导出失败，请重试。');}finally{setBusy(false);}
  };
  return <div className="output-controls"><div className="output-actions"><select aria-label="导出格式" value={format} disabled={busy} onChange={e=>setFormat(e.target.value)}><option value="pdf">PDF · 固定分页</option><option value="docx">Word · 可编辑</option><option value="xlsx">Excel · 可编辑</option><option value="zip">{(packageDocuments?.length ?? 1)>1?'整套单据':'当前单据'} · ZIP</option></select><button type="button" className="button primary" onClick={()=>void download()} disabled={disabled||busy}>{busy?<LoaderCircle size={16} className="spin"/>:<Download size={16}/>} {busy?'正在生成…':'导出文档'}</button>{isDesktopRuntime()?<button type="button" className="icon-button" aria-label="打开导出文件夹" title="打开导出文件夹" onClick={()=>void openExportFolder()}><FolderOpen size={17}/></button>:null}</div>{notice?<p role={error?'alert':'status'} className={`output-notice ${error?'error':''}`}>{notice}</p>:null}</div>;
}

export function DocumentOutput({document,packageDocuments,onExported,active=true}:{document:TradeDocument;packageDocuments?:TradeDocument[];onExported?:()=>void;active?:boolean}) {
  const appearance=useDocumentAppearance();document={...document,appearance};
  const [pdf,setPdf]=useState<PDFDocumentProxy>(),[page,setPage]=useState(1),[loading,setLoading]=useState(true),[error,setError]=useState(''),[zoom,setZoom]=useState('fit');
  const canvas=useRef<HTMLCanvasElement>(null),paper=useRef<HTMLDivElement>(null),rendered=useRef('');const serial=JSON.stringify(document);const current=useRef<PDFDocumentProxy|undefined>(undefined);
  useEffect(()=>{
    if(!active)return;
    if(rendered.current===serial&&current.current){setLoading(false);setError('');return;}
    let alive=true;setLoading(true);setError('');
    const timer=setTimeout(()=>void(async()=>{try{
      const blob=await renderPdf(document);if(!alive)return;
      const pdfjs=await import('pdfjs-dist');pdfjs.GlobalWorkerOptions.workerSrc=workerUrl;
      const next=await pdfjs.getDocument({data:await blob.arrayBuffer(),isEvalSupported:false}).promise;
      if(!alive){await next.destroy();return;}
      const old=current.current;current.current=next;rendered.current=serial;setPdf(next);setPage(p=>Math.min(p,next.numPages));setLoading(false);if(old)void old.destroy();
    }catch(e){if(alive){setError(e instanceof Error?e.message:'分页预览生成失败');setLoading(false);}}})(),650);
    return()=>{alive=false;clearTimeout(timer);};
  },[serial,active]);
  useEffect(()=>()=>{void current.current?.destroy();},[]);
  useEffect(()=>{
    if(!active||!pdf||!canvas.current)return;let canceled=false,task:any;
    void pdf.getPage(page).then(p=>{if(canceled||!canvas.current)return;const c=canvas.current,viewport=p.getViewport({scale:2});c.width=viewport.width;c.height=viewport.height;const ctx=c.getContext('2d');if(ctx)task=p.render({canvasContext:ctx,viewport});return task?.promise;}).catch(e=>{if(!canceled&&e?.name!=='RenderingCancelledException')setError('当前页显示失败，请切换页面重试。');});
    return()=>{canceled=true;task?.cancel();};
  },[pdf,page,active]);
  useEffect(()=>{if(paper.current)paper.current.scrollTop=0;},[page]);
  return <section className="document-output page-view">
    <div className="preview-heading"><div><FileText size={20}/><strong>文档预览</strong><span>A4 · 实际分页</span></div><label className="preview-zoom">缩放<select aria-label="预览缩放" value={zoom} onChange={e=>setZoom(e.target.value)}><option value="fit">适合宽度</option><option value="100">100%</option><option value="125">125%</option><option value="150">150%</option></select></label></div>
    <div className="document-tools"><ExportControls document={document} packageDocuments={packageDocuments} onExported={onExported}/>
    <div className="preview-pagination"><button type="button" className="icon-button" aria-label="上一预览页" disabled={!pdf||page===1} onClick={()=>setPage(page-1)}><ChevronLeft size={17}/></button><label>第 <input aria-label="预览页码" type="number" min="1" max={pdf?.numPages ?? 1} value={page} onChange={e=>setPage(Math.max(1,Math.min(pdf?.numPages ?? 1,Number(e.target.value)||1)))}/> / {pdf?.numPages ?? '—'} 页</label><button type="button" className="icon-button" aria-label="下一预览页" disabled={!pdf||page===pdf.numPages} onClick={()=>setPage(page+1)}><ChevronRight size={17}/></button>{loading?<span><LoaderCircle size={13} className="spin"/> 排版中</span>:null}</div>
    </div>
    <div className="paper-scroll" ref={paper}>{error?<div className="preview-error" role="alert">{error}</div>:null}{!pdf&&loading?<p className="preview-loading">正在生成完整分页预览…</p>:null}<canvas ref={canvas} aria-label={`${document.title} 第 ${page} 页`} className={loading?'updating':''} style={{width:zoom==='fit'?'min(100%, 980px)':`${794*Number(zoom)/100}px`}}/></div>
    <p className="preview-caption">预览与 PDF 共用排版。长内容自动续页，图片保持原比例。</p>
  </section>;
}
