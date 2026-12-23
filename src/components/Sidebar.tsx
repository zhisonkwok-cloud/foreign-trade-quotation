import { CircleDollarSign } from 'lucide-react';
import type { AppView, NavItem } from '../types';

interface SidebarProps {
  items: NavItem[];
  activeView: AppView;
  currentUser: string;
  saveState: 'saving' | 'saved' | 'failed';
  onChange: (view: AppView) => void;
  onOpenExchangeReference: () => void;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export function Sidebar({ items, activeView, currentUser, saveState, onChange, onOpenExchangeReference }: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand-block">
        <div>
          <strong>外贸报价系统</strong>
          <span>开源版 · 本地离线</span>
          <small className="brand-version">v2.0.0-beta.7 · 独立数据</small>
        </div>
      </div>

      <nav className="nav-list" aria-label="主导航">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              className={`nav-item ${activeView === item.id ? 'active' : ''}`}
              type="button"
              onClick={() => onChange(item.id)}
              title={item.label}
            >
              <Icon size={18} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="sidebar-reference">
        <button
          className="nav-item"
          type="button"
          onClick={onOpenExchangeReference}
          title="打开 Google Finance 的 USD/CNY 页面，仅供人工参考，不会修改报价"
        >
          <CircleDollarSign size={18} />
          <span>汇率参考</span>
        </button>
        <small>Google Finance · 仅供人工参考</small>
      </div>

      <div className="sidebar-footer">
        <span className="user-avatar">{initials(currentUser)}</span>
        <div>
          <strong>{currentUser}</strong>
          <span>本机数据 · {saveState === 'saved' ? '已保存' : saveState === 'saving' ? '保存中' : '保存失败'}</span>
        </div>
      </div>
    </aside>
  );
}
