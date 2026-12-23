import { CheckCircle2, Plus, ShieldCheck, Tags, Trash2, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { statusLabels } from '../data/i18n';
import type {
  AppView,
  AppPreferences,
  CurrentUserProfile,
  Customer,
  DocumentTrashItem,
  ImportFeedback,
  PriceAlert,
  Product,
  ProductCategory,
  Quote,
  QuoteLanguage,
  QuoteProfile,
  QuoteProfileVersion,
  RecentQuote,
  RuleSet,
  ShippingDocument,
} from '../types';
import type { BusinessDataPackage, PersonalSettingsPackage } from '../utils/dataPackages';
import { money, total } from '../utils/calculations';
import { importTemplates } from '../utils/importers';
import { ImportControls } from './ImportControls';
import { CategoryManager, CustomerDrawer, ProductDrawer } from './ManagementDialogs';
import { DataBackupCenter } from './DataBackupCenter';
import { PersonalSettings, ProfileManager } from './SettingsViews';

interface LibraryViewProps {
  view: AppView;
  products: Product[];
  allProducts: Product[];
  customers: Customer[];
  categories: ProductCategory[];
  profiles: QuoteProfile[];
  profileVersions: QuoteProfileVersion[];
  ruleSets: RuleSet[];
  preferences: AppPreferences;
  quote?: Quote;
  currentUser: CurrentUserProfile;
  quotes: Quote[];
  shippingDocuments: ShippingDocument[];
  trash: DocumentTrashItem[];
  quoteLanguage: QuoteLanguage;
  recentQuotes: RecentQuote[];
  alerts: PriceAlert[];
  onAddProduct: (productId: string) => void;
  onOpenQuotes: () => void;
  onImportProducts: (file: File) => Promise<void>;
  onImportCustomers: (file: File) => Promise<void>;
  onCreateCustomer: (customer: Omit<Customer, 'id'>) => Customer;
  onCreateProduct: (product: Omit<Product, 'id'>) => Product;
  onDeleteCustomer: (id: string) => void;
  onDeleteProduct: (id: string) => void;
  onAddCategory: (name: string) => ProductCategory | undefined;
  onRenameCategory: (id: string, name: string) => void;
  onDeleteCategory: (id: string, targetId?: string) => void;
  onSaveProfile: (profile: QuoteProfile) => void;
  onDeleteProfile: (id: string) => void;
  onSetDefaultProfile: (id: string) => void;
  onImportProfile: (profile: QuoteProfile, overwrite: boolean) => void;
  onPreferencesChange: (patch: Partial<AppPreferences>) => void;
  onApplyPersonalSettings: (data: PersonalSettingsPackage, overwrite: boolean) => void;
  onUserProfileChange: (profile: CurrentUserProfile) => void;
  onRestoreBusinessData: (data: BusinessDataPackage) => void | Promise<void>;
  importFeedback?: ImportFeedback;
}

export function LibraryView({
  view,
  products,
  allProducts,
  customers,
  categories,
  profiles,
  profileVersions,
  ruleSets,
  preferences,
  quote,
  currentUser,
  quotes,
  shippingDocuments,
  trash,
  quoteLanguage,
  recentQuotes,
  alerts,
  onAddProduct,
  onOpenQuotes,
  onImportProducts,
  onImportCustomers,
  onCreateCustomer,
  onCreateProduct,
  onDeleteCustomer,
  onDeleteProduct,
  onAddCategory,
  onRenameCategory,
  onDeleteCategory,
  onSaveProfile,
  onDeleteProfile,
  onSetDefaultProfile,
  onImportProfile,
  onPreferencesChange,
  onApplyPersonalSettings,
  onUserProfileChange,
  onRestoreBusinessData,
  importFeedback,
}: LibraryViewProps) {
  const [customerDrawerOpen, setCustomerDrawerOpen] = useState(false);
  const [productDrawerOpen, setProductDrawerOpen] = useState(false);
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('');
  const displayedProducts = useMemo(
    () => categoryFilter ? products.filter((product) => product.category === categoryFilter) : products,
    [categoryFilter, products],
  );

  if (view === 'products') {
    return (
      <section className="library-panel">
        <div className="library-header">
          <div>
            <h1>产品价格库</h1>
            <p>根据现有报价表整理，可直接加入报价单。</p>
          </div>
          <div className="library-header-actions">
            <strong>{displayedProducts.length} 个产品</strong>
            <button className="button ghost" type="button" onClick={() => setCategoryManagerOpen(true)}><Tags size={16} />类目管理</button>
            <ImportControls
              label="导入产品"
              templateName="外贸报价系统-产品导入模板.csv"
              templateContent={importTemplates.products}
              onImport={onImportProducts}
            />
            <button className="button primary" type="button" onClick={() => setProductDrawerOpen(true)}><Plus size={16} />新建产品</button>
          </div>
        </div>

        {importFeedback ? <ImportNotice feedback={importFeedback} /> : null}

        <div className="library-filter-row">
          <label>类目筛选<select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="">全部类目</option>{categories.map((category) => <option key={category.id} value={category.name}>{category.name}</option>)}</select></label>
        </div>

        <div className="table-scroll">
          <table className="library-table">
            <thead>
              <tr>
                <th>产品</th>
                <th>品类</th>
                <th>规格</th>
                <th>MOQ</th>
                <th>报价基础</th>
                <th>单价</th>
                <th aria-label="操作" />
              </tr>
            </thead>
            <tbody>
              {displayedProducts.map((product) => (
                <tr key={product.id}>
                  <td>
                    <strong>{product.nameZh}</strong>
                    <span>{product.name}</span>
                  </td>
                  <td>{product.category}</td>
                  <td>{product.specification}</td>
                  <td>
                    {product.moq} {product.unit}
                  </td>
                  <td>{product.tradeBasis}</td>
                  <td>{money(product.unitPrice)}</td>
                  <td>
                    <div className="row-actions"><button className="button compact" type="button" onClick={() => { onAddProduct(product.id); onOpenQuotes(); }}><Plus size={16} /><span>加入报价</span></button><button className="icon-button danger" type="button" title="删除产品" onClick={() => { if (window.confirm(`确定删除“${product.nameZh}”吗？已有报价明细不会受影响。`)) onDeleteProduct(product.id); }}><Trash2 size={15} /></button></div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ProductDrawer open={productDrawerOpen} categories={categories} tradeTerms={preferences.tradeTerms} onClose={() => setProductDrawerOpen(false)} onSave={onCreateProduct} />
        <CategoryManager open={categoryManagerOpen} categories={categories} products={allProducts} onClose={() => setCategoryManagerOpen(false)} onAdd={onAddCategory} onRename={onRenameCategory} onDelete={onDeleteCategory} />
      </section>
    );
  }

  if (view === 'customers') {
    return (
      <section className="library-panel">
        <div className="library-header">
          <div>
            <h1>客户资料</h1>
            <p>管理客户、国家、负责人、货代和联系方式。</p>
          </div>
          <div className="library-header-actions">
            <strong>{customers.length} 个客户</strong>
            <ImportControls
              label="导入客户"
              templateName="外贸报价系统-客户导入模板.csv"
              templateContent={importTemplates.customers}
              onImport={onImportCustomers}
            />
            <button className="button primary" type="button" onClick={() => setCustomerDrawerOpen(true)}><UserPlus size={16} />新建客户</button>
          </div>
        </div>
        {importFeedback ? <ImportNotice feedback={importFeedback} /> : null}
        <div className="customer-grid">
          {customers.map((customer) => (
            <div className="customer-card" key={customer.id}>
              <div className="customer-card-head"><strong>{customer.company || customer.contact}</strong><button className="icon-button danger" type="button" title="删除客户" disabled={customers.length <= 1 || customer.id === quote?.customerId} onClick={() => { if (window.confirm(`确定删除“${customer.company || customer.contact}”吗？`)) onDeleteCustomer(customer.id); }}><Trash2 size={15} /></button></div>
              <span>{customer.country || '未填写国家 / 地区'}</span>
              <p>{customer.contact}</p>
              <p>{customer.forwarder}</p>
              <b>{customer.owner}</b>
            </div>
          ))}
        </div>
        <CustomerDrawer open={customerDrawerOpen} owner={currentUser.name} onClose={() => setCustomerDrawerOpen(false)} onSave={onCreateCustomer} />
      </section>
    );
  }

  if (view === 'approvals') {
    return (
      <section className="library-panel">
        <div className="library-header">
          <div>
            <h1>本机内部复核</h1>
            <p>查看规则标记的本机复核状态；本阶段不包含经理审批或多人权限。</p>
          </div>
          <ShieldCheck size={24} />
        </div>
        {quote ? <div className="approval-grid">
          <div className="approval-row pending">
            <CheckCircle2 size={18} />
            <div>
              <strong>{quote.piNo}</strong>
              <span>
                当前报价总额 {money(total(quote))} · 状态 {statusLabels[quote.status]}
              </span>
            </div>
          </div>
          {recentQuotes.map((item) => (
            <div className="approval-row" key={item.quoteNo}>
              <CheckCircle2 size={18} />
              <div>
                <strong>{item.quoteNo}</strong>
                <span>
                  {item.customer} · {statusLabels[item.status]} · {money(item.total)}
                </span>
              </div>
            </div>
          ))}
        </div> : <div className="table-empty"><CheckCircle2 size={28} /><strong>暂无需内部复核的报价</strong><span>新建并完善报价后，本机复核标记会显示在这里。</span></div>}
      </section>
    );
  }

  if (view === 'templates') {
    return <ProfileManager profiles={profiles} onSave={onSaveProfile} onDelete={onDeleteProfile} onSetDefault={onSetDefaultProfile} onImport={onImportProfile} />;
  }

  if (view === 'files') {
    return (
      <DataBackupCenter
        currentUser={currentUser}
        customers={customers}
        products={allProducts}
        categories={categories}
        quotes={quotes}
        shippingDocuments={shippingDocuments}
        trash={trash}
        profiles={profiles}
        profileVersions={profileVersions}
        ruleSets={ruleSets}
        preferences={preferences}
        quoteLanguage={quoteLanguage}
        onRestore={onRestoreBusinessData}
      />
    );
  }

  if (view === 'settings') {
    return <PersonalSettings profiles={profiles} categories={categories} preferences={preferences} currentUser={currentUser} onChange={onPreferencesChange} onUserProfileChange={onUserProfileChange} onApply={onApplyPersonalSettings} />;
  }

  return (
    <section className="library-panel">
      <div className="library-header">
        <div>
          <h1>工作台</h1>
          <p>查看报价动态和产品价格提醒。</p>
        </div>
      </div>
      <div className="alert-list">
        {alerts.map((alert) => (
          <div className={`alert-row ${alert.severity}`} key={alert.message}>
            <span />
            <div>
              <strong>{alert.product}</strong>
              <p>{alert.message}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function ImportNotice({ feedback }: { feedback: ImportFeedback }) {
  return (
    <div className={`import-notice ${feedback.tone}`} role="status">
      <CheckCircle2 size={17} />
      <div>
        <strong>{feedback.title}</strong>
        <span>{feedback.detail}</span>
      </div>
    </div>
  );
}
