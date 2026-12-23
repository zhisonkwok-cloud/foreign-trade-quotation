import {createContext,useContext,useLayoutEffect,type CSSProperties,type ReactNode} from 'react';
import {Check} from 'lucide-react';
import type {AppPreferences} from '../types';
import {palettes,paletteFor,normalizeAppearance,documentAppearance,documentColors,defaultAppearance,type Appearance} from '../utils/appearance';
import '../appearance.css';

const AppearanceContext=createContext<Appearance>(defaultAppearance);
export const useDocumentAppearance=()=>documentAppearance(useContext(AppearanceContext));
export function AppearanceProvider({value,children}:{value?:Appearance;children:ReactNode}) {
  const a=normalizeAppearance(value),p=paletteFor(a.system);
  useLayoutEffect(()=>{
    const root=document.documentElement;
    const tokens:{[key:string]:string}={bg:p.bg,'panel-soft':p.row,line:'#DCE1E7','line-strong':'#B8C1CD',text:'#26313E',muted:'#627080',teal:p.main,'teal-soft':p.soft,blue:p.main,'theme-side':p.side};
    for(const [key,value] of Object.entries(tokens))root.style.setProperty('--'+key,value);
    root.dataset.appearance=p.id;
  },[p]);
  return <AppearanceContext.Provider value={a}>{children}</AppearanceContext.Provider>;
}
export function AppearanceSettings({preferences,onChange}:{preferences:AppPreferences;onChange:(patch:Partial<AppPreferences>)=>void}) {
  const a=normalizeAppearance(preferences.appearance),c=documentColors(documentAppearance(a));
  const update=(patch:Partial<Appearance>)=>onChange({appearance:{...a,...patch}});
  return <section className="appearance-settings" aria-label="个性化外观">
    <div className="appearance-heading"><div><h2>个性化外观</h2><p>选择你习惯的工作色彩。点击即应用，自动保存。</p></div><button type="button" className="button ghost" onClick={()=>onChange({appearance:{...defaultAppearance}})}>恢复推荐配色</button></div>
    <h3>系统配色</h3><div className="palette-grid" role="group" aria-label="系统配色">
      {palettes.map(p=><button type="button" key={p.id} className="palette-option" aria-pressed={a.system===p.id} onClick={()=>update({system:p.id})} style={{'--sample-main':p.main,'--sample-soft':p.soft,'--sample-bg':p.bg,'--sample-side':p.side} as CSSProperties}>
        <span className="palette-mini" aria-hidden="true"><span className="mini-side"><i/><i/><i/></span><span className="mini-body"><i/><span/><span/><b/></span></span>
        <span className="palette-title">{p.name}{a.system===p.id?<Check size={16}/>:null}</span><small>{p.note}</small>
      </button>)}
    </div>
    <div className="appearance-document"><div><h3>单据与表格</h3><p>报价、PI、CI、装箱单共用。也可以与系统颜色分开设置。</p>
      <label>单据配色<select aria-label="单据配色" value={a.document} onChange={e=>update({document:e.target.value as Appearance['document']})}><option value="follow">跟随系统配色</option>{palettes.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>表头样式<select aria-label="表头样式" value={a.header} onChange={e=>update({header:e.target.value as Appearance['header']})}><option value="solid">深色表头</option><option value="soft">浅色表头</option><option value="line">白底细线</option></select></label>
    </div><div className="appearance-sample" style={{'--doc-accent':c.accent,'--doc-soft':c.pale,'--doc-head':c.headFill,'--doc-text':c.headText} as CSSProperties}><small>配色示例 · 非业务数据</small><strong>PRODUCT QUOTATION</strong><table><thead><tr><th>PRODUCT</th><th>QTY</th><th>AMOUNT</th></tr></thead><tbody><tr><td>Wall panel</td><td>10</td><td>100.00</td></tr><tr><td>Decorative trim</td><td>4</td><td>55.60</td></tr></tbody><tfoot><tr><th colSpan={2}>TOTAL · USD</th><td>155.60</td></tr></tfoot></table><p>PDF / Word / Excel</p></div></div>
    <p className="appearance-note" role="status">当前：{paletteFor(a.system).name} · 自动保存。配色用于预览和新导出的文件，已导出的文件与报价内容保持原样。</p>
  </section>;
}
