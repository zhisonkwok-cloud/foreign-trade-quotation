import {
  Check,
  CheckCircle2,
  Circle,
  Clock3,
  Eye,
  FileSearch,
  MessageSquareText,
  PencilLine,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { quoteLanguages, quoteTypeLabels, statusLabels } from '../data/i18n';
import type {
  CustomerFollowUp,
  DashboardQuote,
  DashboardTask,
  ImportFeedback,
  QuoteStatus,
} from '../types';
import { importTemplates } from '../utils/importers';
import { ImportControls } from './ImportControls';

type QuoteFilter = 'recent' | QuoteStatus;

interface DashboardViewProps {
  quotes: DashboardQuote[];
  tasks: DashboardTask[];
  followUps: CustomerFollowUp[];
  currentUser: string;
  onNewQuote: () => void;
  onOpenQuote: (quote: DashboardQuote) => void;
  onDeleteQuote: (quote: DashboardQuote) => void;
  onImportInquiry: (file: File) => Promise<void>;
  onImportLegacyQuote: (file: File) => Promise<void>;
  importFeedback?: ImportFeedback;
}

const quoteFilters: Array<{ id: QuoteFilter; label: string }> = [
  { id: 'recent', label: '最近编辑' },
  { id: 'Draft', label: '草稿' },
  { id: 'Needs Review', label: '需内部复核' },
  { id: 'Sent', label: '已发送' },
  { id: 'Won', label: '已成交' },
];

const statusClass: Record<QuoteStatus, string> = {
  Draft: 'draft',
  'Needs Review': 'review',
  'Ready to Send': 'ready',
  Sent: 'sent',
  Won: 'won',
};

const languageName = (code: DashboardQuote['language']) =>
  quoteLanguages.find((language) => language.code === code)?.label ?? code;

const quoteMoney = (value: number, currency: DashboardQuote['currency']) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);

const todayLabel = () =>
  new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  }).format(new Date());

export function DashboardView({
  quotes,
  tasks,
  followUps,
  currentUser,
  onNewQuote,
  onOpenQuote,
  onDeleteQuote,
  onImportInquiry,
  onImportLegacyQuote,
  importFeedback,
}: DashboardViewProps) {
  const [activeFilter, setActiveFilter] = useState<QuoteFilter>('recent');
  const [quoteSearch, setQuoteSearch] = useState('');
  const [openTasks, setOpenTasks] = useState(tasks);
  const [recordedFollowUps, setRecordedFollowUps] = useState<string[]>([]);
  const legacyImportRef = useRef<HTMLInputElement>(null);

  const visibleQuotes = useMemo(() => {
    const term = quoteSearch.trim().toLowerCase();
    return quotes.filter((quote) => {
      const matchesFilter = activeFilter === 'recent' || quote.status === activeFilter;
      const matchesSearch =
        !term ||
        [quote.customer, quote.quoteNo, quote.country]
          .join(' ')
          .toLowerCase()
          .includes(term);
      return matchesFilter && matchesSearch;
    });
  }, [activeFilter, quoteSearch, quotes]);

  const filterOptions = useMemo(
    () =>
      quoteFilters.map((filter) => ({
        ...filter,
        count:
          filter.id === 'recent'
            ? quotes.length
            : quotes.filter((quote) => quote.status === filter.id).length,
      })),
    [quotes],
  );

  const draftCount = quotes.filter((quote) => quote.status === 'Draft').length;
  const reviewCount = quotes.filter((quote) => quote.status === 'Needs Review').length;

  const completeTask = (taskId: string) => {
    setOpenTasks((current) => current.filter((task) => task.id !== taskId));
  };

  const toggleFollowUp = (followUpId: string) => {
    setRecordedFollowUps((current) =>
      current.includes(followUpId)
        ? current.filter((id) => id !== followUpId)
        : [...current, followUpId],
    );
  };

  return (
    <div className="dashboard-view">
      <header className="dashboard-header">
        <div>
          <h1>我的工作台</h1>
          <p>
            上午好，{currentUser} · {todayLabel()}
          </p>
        </div>
        <div className="dashboard-header-actions">
          <input ref={legacyImportRef} className="visually-hidden" type="file" accept=".xlsx,.xls" onChange={(event) => { const file = event.target.files?.[0]; if (file) void onImportLegacyQuote(file); event.currentTarget.value = ''; }} />
          <button className="button ghost" type="button" onClick={() => legacyImportRef.current?.click()}><FileSearch size={17} /><span>导入旧报价</span></button>
          <ImportControls
            label="导入客户询价"
            templateName="外贸报价系统-客户询价导入模板.csv"
            templateContent={importTemplates.inquiry}
            onImport={onImportInquiry}
          />
          <button className="button primary" type="button" onClick={onNewQuote}>
            <Plus size={17} />
            <span>新建报价</span>
          </button>
        </div>
      </header>

      {importFeedback ? (
        <div className={`dashboard-notice ${importFeedback.tone}`} role="status">
          <CheckCircle2 size={16} />
          <span>
            <strong>{importFeedback.title}</strong> · {importFeedback.detail}
          </span>
        </div>
      ) : null}

      <section className="dashboard-summary" aria-label="个人报价摘要">
        <div className="dashboard-summary-intro">
          <strong>继续处理你的报价工作</strong>
          <span>最近编辑：{quotes[0]?.customer ?? '暂无报价'} · {quotes[0]?.updatedAt}</span>
        </div>
        <div className="dashboard-summary-item">
          <span>我的报价</span>
          <strong>{quotes.length}</strong>
          <small>本机保存的报价</small>
        </div>
        <div className="dashboard-summary-item">
          <span>草稿</span>
          <strong>{draftCount}</strong>
          <small>{draftCount ? '待继续完善' : '暂无草稿'}</small>
        </div>
        <div className="dashboard-summary-item">
          <span>需内部复核</span>
          <strong>{reviewCount}</strong>
          <small>{reviewCount ? '等待本机复核' : '暂无需内部复核'}</small>
        </div>
        <div className="dashboard-summary-item">
          <span>待跟进</span>
          <strong>{followUps.length}</strong>
          <small>{followUps.some((item) => item.idleDays >= 7) ? '有客户已超期' : '跟进节奏正常'}</small>
        </div>
      </section>

      <div className="dashboard-content-grid">
        <section className="dashboard-panel dashboard-quotes-panel">
          <div className="dashboard-panel-heading">
            <div>
              <h2>我的报价</h2>
              <span>优先显示最近处理的报价</span>
            </div>
            <button className="text-button" type="button" onClick={() => setActiveFilter('recent')}>
              查看全部报价
            </button>
          </div>

          <div className="dashboard-quote-tools">
            <div className="dashboard-tabs" role="tablist" aria-label="报价状态筛选">
              {filterOptions.map((filter) => (
                <button
                  key={filter.id}
                  className={activeFilter === filter.id ? 'active' : ''}
                  type="button"
                  role="tab"
                  aria-selected={activeFilter === filter.id}
                  onClick={() => setActiveFilter(filter.id)}
                >
                  {filter.label} <span>{filter.count}</span>
                </button>
              ))}
            </div>
            <label className="dashboard-search">
              <Search size={15} />
              <input
                value={quoteSearch}
                onChange={(event) => setQuoteSearch(event.target.value)}
                placeholder="搜索客户或报价编号"
              />
            </label>
          </div>

          <div className="dashboard-table-scroll">
            <table className="dashboard-quote-table">
              <thead>
                <tr>
                  <th>客户与报价编号</th>
                  <th>报价金额</th>
                  <th>状态</th>
                  <th>报价语言</th>
                  <th>最后更新</th>
                  <th aria-label="操作" />
                </tr>
              </thead>
              <tbody>
                {visibleQuotes.map((quote) => {
                  const isEditable = quote.status === 'Draft' || quote.status === 'Needs Review';
                  return (
                    <tr key={quote.quoteNo}>
                      <td>
                        <strong>{quote.customer}</strong>
                        <span>
                          {quote.quoteNo} · {quoteTypeLabels[quote.type]}
                        </span>
                        {quote.sourceQuoteNo ? <small>来源：{quote.sourceQuoteNo}</small> : null}
                      </td>
                      <td className="dashboard-amount">
                        {quoteMoney(quote.total, quote.currency)}
                      </td>
                      <td>
                        <span className={`dashboard-status ${statusClass[quote.status]}`}>
                          {statusLabels[quote.status]}
                        </span>
                      </td>
                      <td>{languageName(quote.language)}</td>
                      <td>{quote.updatedAt}</td>
                      <td>
                        <div className="dashboard-row-actions"><button
                          className="dashboard-row-action"
                          type="button"
                          onClick={() => onOpenQuote(quote)}
                        >
                          {isEditable ? <PencilLine size={14} /> : <Eye size={14} />}
                          <span>{isEditable ? '继续编辑' : '查看'}</span>
                        </button><button className="icon-button danger" type="button" title="删除单据" onClick={() => onDeleteQuote(quote)}><Trash2 size={14} /></button></div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {visibleQuotes.length === 0 ? (
            <div className="dashboard-empty">
              <FileSearch size={24} />
              <strong>没有找到符合条件的报价</strong>
              <span>请更换状态或搜索关键词。</span>
            </div>
          ) : (
            <div className="dashboard-table-footer">
              <span>当前显示 {visibleQuotes.length} 份报价</span>
              <span>共 {quotes.length} 份个人报价</span>
            </div>
          )}
        </section>

        <aside className="dashboard-side-column">
          <section className="dashboard-panel">
            <div className="dashboard-panel-heading compact">
              <div>
                <h2>待我处理</h2>
                <span>{openTasks.length} 项未完成</span>
              </div>
              <Clock3 size={17} />
            </div>
            <div className="dashboard-task-list">
              {openTasks.map((task) => (
                <div className={`dashboard-task ${task.urgent ? 'urgent' : ''}`} key={task.id}>
                  <button
                    className="task-check"
                    type="button"
                    onClick={() => completeTask(task.id)}
                    title="标记为已完成"
                  >
                    <Circle size={17} />
                  </button>
                  <div>
                    <strong>{task.title}</strong>
                    <span>{task.detail}</span>
                    <small>{task.due}</small>
                  </div>
                </div>
              ))}
              {openTasks.length === 0 ? (
                <div className="dashboard-side-empty">
                  <CheckCircle2 size={20} />
                  <span>今天的待办已全部完成</span>
                </div>
              ) : null}
            </div>
          </section>

          <section className="dashboard-panel">
            <div className="dashboard-panel-heading compact">
              <div>
                <h2>客户跟进</h2>
                <span>{followUps.length} 位客户</span>
              </div>
              <MessageSquareText size={17} />
            </div>
            <div className="dashboard-follow-list">
              {followUps.map((followUp) => {
                const recorded = recordedFollowUps.includes(followUp.id);
                return (
                  <div className="dashboard-follow-up" key={followUp.id}>
                    <div>
                      <strong>{followUp.customer}</strong>
                      <span>{followUp.summary}</span>
                      <small>{followUp.idleDays} 天未更新</small>
                    </div>
                    <button
                      className={recorded ? 'recorded' : ''}
                      type="button"
                      onClick={() => toggleFollowUp(followUp.id)}
                    >
                      {recorded ? <Check size={13} /> : <MessageSquareText size={13} />}
                      <span>{recorded ? '已记录' : '记录跟进'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
