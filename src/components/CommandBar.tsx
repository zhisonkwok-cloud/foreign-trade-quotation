import { FileDown, Plus, Printer, Search } from 'lucide-react';
import type { AppView, Quote } from '../types';

interface CommandBarProps {
  quote: Quote;
  search: string;
  activeView: AppView;
  onSearchChange: (value: string) => void;
  onNewQuote: () => void;
  onPrintPi: () => void;
}

const viewTitle: Record<AppView, string> = {
  dashboard: '报价工作台',
  quotes: '报价编辑',
  products: '产品价格库',
  customers: '客户资料',
  templates: '单据模板',
  rules: '通用规则',
  approvals: '内部复核',
  files: '报价文件',
  shipping: '出货文件',
  trash: '回收站',
  settings: '团队设置',
};

export function CommandBar({
  quote,
  search,
  activeView,
  onSearchChange,
  onNewQuote,
  onPrintPi,
}: CommandBarProps) {
  const isQuoteView = activeView === 'quotes';

  return (
    <header className="topbar">
      <div className="topbar-title">
        <span>{viewTitle[activeView]}</span>
        <strong>{isQuoteView ? quote.quoteNo : activeView === 'shipping' ? 'CI 与装箱单' : '资料与基础设置'}</strong>
      </div>

      <label className="search-box">
        <Search size={17} />
        <input
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="搜索产品、客户、报价单"
        />
      </label>

      <div className="topbar-actions">
        <button className="button primary" type="button" onClick={onNewQuote} title="新建报价">
          <Plus size={17} />
          <span>新建报价</span>
        </button>
      </div>
    </header>
  );
}
