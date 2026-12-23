import { Check, Plus, Save, Tags, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Customer, Product, ProductCategory, TradeTerm } from '../types';

interface DrawerProps {
  open: boolean;
  title: string;
  description: string;
  children: React.ReactNode;
  onClose: () => void;
}

function Drawer({ open, title, description, children, onClose }: DrawerProps) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  if (!open) return null;
  return (
    <div className="dialog-layer" role="presentation">
      <button className="dialog-backdrop" type="button" aria-label="关闭" onClick={onClose} />
      <aside className="management-drawer" role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <div><h2>{title}</h2><p>{description}</p></div>
          <button className="icon-button" type="button" onClick={onClose} title="关闭"><X size={18} /></button>
        </header>
        {children}
      </aside>
    </div>
  );
}

const emptyCustomer = (owner: string): Omit<Customer, 'id'> => ({
  company: '',
  country: '',
  contact: '',
  email: '',
  phone: '',
  forwarder: '',
  address: '',
  owner,
});

export function CustomerDrawer({
  open,
  owner,
  onClose,
  onSave,
}: {
  open: boolean;
  owner: string;
  onClose: () => void;
  onSave: (customer: Omit<Customer, 'id'>) => Customer;
}) {
  const [form, setForm] = useState(() => emptyCustomer(owner));
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setForm(emptyCustomer(owner));
      setError('');
    }
  }, [open, owner]);

  const update = (field: keyof Omit<Customer, 'id'>, value: string) =>
    setForm((current) => ({ ...current, [field]: value }));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.contact.trim()) {
      setError('请填写联系人。');
      return;
    }
    onSave({
      ...form,
      company: form.company.trim(),
      country: form.country.trim(),
      contact: form.contact.trim(),
    });
    onClose();
  };

  return (
    <Drawer open={open} title="新建客户" description="适合临时新增一两个客户，保存后立即可用于报价。" onClose={onClose}>
      <form className="drawer-form" onSubmit={submit}>
        <div className="drawer-form-grid">
          <label className="field-full">公司名称<input value={form.company} onChange={(event) => update('company', event.target.value)} /></label>
          <label>国家 / 地区<input value={form.country} onChange={(event) => update('country', event.target.value)} /></label>
          <label>联系人 *<input value={form.contact} onChange={(event) => update('contact', event.target.value)} autoFocus /></label>
          <label>邮箱<input type="email" value={form.email} onChange={(event) => update('email', event.target.value)} /></label>
          <label>电话<input value={form.phone} onChange={(event) => update('phone', event.target.value)} /></label>
          <label className="field-full">货代<input value={form.forwarder} onChange={(event) => update('forwarder', event.target.value)} /></label>
          <label className="field-full">地址<textarea rows={3} value={form.address} onChange={(event) => update('address', event.target.value)} /></label>
          <label className="field-full">负责人<input value={form.owner} onChange={(event) => update('owner', event.target.value)} /></label>
        </div>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <footer className="drawer-footer">
          <button className="button ghost" type="button" onClick={onClose}>取消</button>
          <button className="button primary" type="submit"><Save size={16} />保存客户</button>
        </footer>
      </form>
    </Drawer>
  );
}

const emptyProduct = (category: string, tradeTerm: TradeTerm): Omit<Product, 'id'> => ({
  category,
  name: '',
  nameZh: '',
  localizedNames: { en: '', es: '', fr: '', ar: '' },
  specification: '',
  material: '',
  surface: '',
  unit: 'PCS',
  unitPrice: 0,
  moq: 1,
  weight: '',
  tradeBasis: tradeTerm,
  packing: '',
  source: '页面新增',
});

export function ProductDrawer({
  open,
  categories,
  tradeTerms,
  onClose,
  onSave,
}: {
  open: boolean;
  categories: ProductCategory[];
  tradeTerms: TradeTerm[];
  onClose: () => void;
  onSave: (product: Omit<Product, 'id'>) => Product;
}) {
  const initialCategory = categories[0]?.name ?? '未分类';
  const [form, setForm] = useState(() => emptyProduct(initialCategory, tradeTerms[0] ?? 'EXW'));
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setForm(emptyProduct(categories[0]?.name ?? '未分类', tradeTerms[0] ?? 'EXW'));
      setError('');
    }
  }, [categories, open, tradeTerms]);

  const update = <K extends keyof Omit<Product, 'id'>>(field: K, value: Omit<Product, 'id'>[K]) =>
    setForm((current) => ({ ...current, [field]: value }));
  const updateLocalized = (language: 'en' | 'es' | 'fr' | 'ar', value: string) =>
    setForm((current) => ({
      ...current,
      localizedNames: { ...current.localizedNames, [language]: value },
    }));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim() || !form.nameZh.trim() || !form.category) {
      setError('请填写中英文产品名称并选择类目。');
      return;
    }
    onSave({
      ...form,
      localizedNames: {
        ...form.localizedNames,
        en: form.localizedNames.en || form.name,
        es: form.localizedNames.es || form.name,
        fr: form.localizedNames.fr || form.name,
        ar: form.localizedNames.ar || form.name,
      },
    });
    onClose();
  };

  return (
    <Drawer open={open} title="新建产品" description="直接填写单个产品，适合临时补充报价资料。" onClose={onClose}>
      <form className="drawer-form" onSubmit={submit}>
        <div className="drawer-form-grid">
          <label>中文名称 *<input value={form.nameZh} onChange={(event) => update('nameZh', event.target.value)} autoFocus /></label>
          <label>英文名称 *<input value={form.name} onChange={(event) => update('name', event.target.value)} /></label>
          <label>产品类目 *<select value={form.category} onChange={(event) => update('category', event.target.value)}>{categories.map((category) => <option key={category.id} value={category.name}>{category.name}</option>)}</select></label>
          <label>规格<input value={form.specification} onChange={(event) => update('specification', event.target.value)} /></label>
          <label>单位<input value={form.unit} onChange={(event) => update('unit', event.target.value)} /></label>
          <label>单价<input type="number" min="0" step="0.01" value={form.unitPrice} onChange={(event) => update('unitPrice', Number(event.target.value))} /></label>
          <label>起订量<input type="number" min="1" value={form.moq} onChange={(event) => update('moq', Number(event.target.value))} /></label>
          <label>贸易条款<select value={form.tradeBasis} onChange={(event) => update('tradeBasis', event.target.value)}>{tradeTerms.map((term) => <option key={term}>{term}</option>)}</select></label>
          <label>材质<input value={form.material} onChange={(event) => update('material', event.target.value)} /></label>
          <label>表面<input value={form.surface} onChange={(event) => update('surface', event.target.value)} /></label>
          <label>重量<input value={form.weight} onChange={(event) => update('weight', event.target.value)} /></label>
          <label>来源<input value={form.source} onChange={(event) => update('source', event.target.value)} /></label>
          <label className="field-full">包装<textarea rows={2} value={form.packing} onChange={(event) => update('packing', event.target.value)} /></label>
          <label>西语名称<input value={form.localizedNames.es} onChange={(event) => updateLocalized('es', event.target.value)} /></label>
          <label>法语名称<input value={form.localizedNames.fr} onChange={(event) => updateLocalized('fr', event.target.value)} /></label>
          <label className="field-full">阿拉伯语名称<input dir="rtl" value={form.localizedNames.ar} onChange={(event) => updateLocalized('ar', event.target.value)} /></label>
        </div>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <footer className="drawer-footer">
          <button className="button ghost" type="button" onClick={onClose}>取消</button>
          <button className="button primary" type="submit"><Save size={16} />保存产品</button>
        </footer>
      </form>
    </Drawer>
  );
}

export function CategoryManager({
  open,
  categories,
  products,
  onClose,
  onAdd,
  onRename,
  onDelete,
}: {
  open: boolean;
  categories: ProductCategory[];
  products: Product[];
  onClose: () => void;
  onAdd: (name: string) => ProductCategory | undefined;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string, targetId?: string) => void;
}) {
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState<Record<string, string>>({});
  const [transferFrom, setTransferFrom] = useState('');
  const [transferTarget, setTransferTarget] = useState('');
  const counts = useMemo(() => {
    const next = new Map<string, number>();
    products.forEach((product) => next.set(product.category, (next.get(product.category) ?? 0) + 1));
    return next;
  }, [products]);

  if (!open) return null;
  const add = () => {
    if (onAdd(newName)) setNewName('');
  };

  return (
    <div className="dialog-layer" role="presentation">
      <button className="dialog-backdrop" type="button" aria-label="关闭" onClick={onClose} />
      <section className="category-dialog" role="dialog" aria-modal="true" aria-label="类目管理">
        <header><div><Tags size={21} /><div><h2>类目管理</h2><p>新增、重命名或安全转移产品类目。</p></div></div><button className="icon-button" type="button" onClick={onClose} title="关闭"><X size={18} /></button></header>
        <div className="category-add"><input placeholder="输入新类目名称" value={newName} onChange={(event) => setNewName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') add(); }} /><button className="button primary" type="button" onClick={add}><Plus size={16} />新增</button></div>
        <div className="category-list">
          {categories.map((category) => {
            const count = counts.get(category.name) ?? 0;
            const isTransferring = transferFrom === category.id;
            return (
              <div className="category-row" key={category.id}>
                <div className="category-main">
                  <input value={editing[category.id] ?? category.name} onChange={(event) => setEditing((current) => ({ ...current, [category.id]: event.target.value }))} />
                  <span>{count} 个产品</span>
                  <button className="icon-button" type="button" title="保存类目名称" onClick={() => onRename(category.id, editing[category.id] ?? category.name)}><Check size={16} /></button>
                  <button className="icon-button danger" type="button" title="删除类目" disabled={categories.length <= 1} onClick={() => {
                    if (count) {
                      setTransferFrom(category.id);
                      setTransferTarget(categories.find((item) => item.id !== category.id)?.id ?? '');
                    } else {
                      onDelete(category.id);
                    }
                  }}><Trash2 size={16} /></button>
                </div>
                {isTransferring ? (
                  <div className="category-transfer">
                    <span>该类目仍有产品，请转移到：</span>
                    <select value={transferTarget} onChange={(event) => setTransferTarget(event.target.value)}>{categories.filter((item) => item.id !== category.id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
                    <button className="button danger-text" type="button" onClick={() => { onDelete(category.id, transferTarget); setTransferFrom(''); }}>转移并删除</button>
                    <button className="button ghost" type="button" onClick={() => setTransferFrom('')}>取消</button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
