import { FileSearch, Plus } from 'lucide-react';
import { useRef } from 'react';

export function QuoteEmptyState({
  onNewQuote,
  onImportLegacyQuote,
}: {
  onNewQuote: () => void;
  onImportLegacyQuote: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <section className="quote-empty-state">
      <div className="quote-empty-icon"><FileSearch size={34} /></div>
      <span className="eyebrow">报价单</span>
      <h1>还没有报价</h1>
      <p>新建一份空白报价，或从旧 Excel 中识别买方、产品和报价条款。</p>
      <div><button className="button primary" type="button" onClick={onNewQuote}><Plus size={17} />新建报价</button><input ref={inputRef} className="visually-hidden" type="file" accept=".xlsx,.xls" onChange={(event) => { const file = event.target.files?.[0]; if (file) onImportLegacyQuote(file); event.currentTarget.value = ''; }} /><button className="button ghost" type="button" onClick={() => inputRef.current?.click()}><FileSearch size={17} />导入旧报价 Excel</button></div>
    </section>
  );
}
