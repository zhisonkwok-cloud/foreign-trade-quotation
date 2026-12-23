import {AppearanceSettings} from './AppearanceSettings';
import {
  Building2,
  Check,
  Copy,
  Download,
  FileJson,
  Landmark,
  Pencil,
  Plus,
  Save,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AppPreferences, CurrentUserProfile, ProductCategory, QuoteLanguage, QuoteProfile } from '../types';
import {
  downloadJson,
  isPersonalSettingsPackage,
  isProfilePackage,
  readJsonFile,
  type PersonalSettingsPackage,
  type ProfilePackage,
} from '../utils/dataPackages';
import { imageFileToQuoteImage } from '../utils/media';
import { hydratePortableProfile, hydratePortableProfiles } from '../utils/portableBackupMedia';
import { StoredMediaImage } from './StoredMediaImage';
import { UserProfileSettings } from './UserProfileViews';

const createProfileId = () => `profile-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const emptyProfile = (): QuoteProfile => ({
  id: createProfileId(),
  name: '',
  isDefault: false,
  companyName: '',
  companyNameZh: '',
  logoDataUrl: '',
  website: '',
  address: '',
  contactName: '',
  email: '',
  phone: '',
  beneficiary: '',
  bankName: '',
  bankAddress: '',
  swiftCode: '',
  accountNo: '',
  currency: 'USD',
  paymentNote: '',
});

const profileLogoImage = (profile: QuoteProfile) => ({
  dataUrl: profile.logoDataUrl,
  mediaId: profile.logoMediaId,
  fileName: profile.logoFileName || 'company-logo',
  mimeType: profile.logoMimeType || 'image/png',
  byteSize: profile.logoByteSize,
});

export function ProfileManager({
  profiles,
  onSave,
  onDelete,
  onSetDefault,
  onImport,
}: {
  profiles: QuoteProfile[];
  onSave: (profile: QuoteProfile) => void;
  onDelete: (id: string) => void;
  onSetDefault: (id: string) => void;
  onImport: (profile: QuoteProfile, overwrite: boolean) => void;
}) {
  const [editing, setEditing] = useState<QuoteProfile>();
  const [notice, setNotice] = useState('');
  const [pendingImport, setPendingImport] = useState<QuoteProfile>();
  const importRef = useRef<HTMLInputElement>(null);
  const importTriggerRef = useRef<HTMLButtonElement>(null);
  const importCancelRef = useRef<HTMLButtonElement>(null);
  const importCopyRef = useRef<HTMLButtonElement>(null);
  const importOverwriteRef = useRef<HTMLButtonElement>(null);

  const closePendingImport = () => {
    setPendingImport(undefined);
    requestAnimationFrame(() => importTriggerRef.current?.focus());
  };

  useEffect(() => {
    if (!pendingImport) return;
    importCancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePendingImport();
        return;
      }
      if (event.key !== 'Tab') return;
      const controls = [importCancelRef.current, importCopyRef.current, importOverwriteRef.current].filter(Boolean) as HTMLButtonElement[];
      const currentIndex = controls.indexOf(document.activeElement as HTMLButtonElement);
      if (event.shiftKey && currentIndex === 0) {
        event.preventDefault();
        controls[controls.length - 1]?.focus();
      } else if (!event.shiftKey && currentIndex === controls.length - 1) {
        event.preventDefault();
        controls[0]?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingImport]);

  const exportProfile = async (profile: QuoteProfile) => {
    const payload: ProfilePackage = {
      type: 'hyj-quote-profile',
      version: 1,
      exportedAt: new Date().toISOString(),
      profile: await hydratePortableProfile(profile),
    };
    downloadJson(`外贸报价系统-公司抬头-${profile.name}.json`, payload);
  };

  const importFile = async (file?: File) => {
    if (!file) return;
    try {
      const payload = await readJsonFile<unknown>(file);
      if (!isProfilePackage(payload)) throw new Error('这个文件不是有效的公司抬头模板。');
      const duplicate = profiles.some((profile) => profile.name.trim().toLowerCase() === payload.profile.name.trim().toLowerCase());
      if (duplicate) {
        setPendingImport(payload.profile);
      } else {
        onImport(payload.profile, false);
        setNotice('公司抬头模板已导入。');
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '公司抬头模板导入失败。');
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  };

  return (
    <section className="library-panel profile-manager">
      <div className="library-header">
        <div><h1>公司抬头管理</h1><p>维护多套公司信息、Logo 与收款账户；每次保存生成新的本机模板版本，新报价可快速切换。</p></div>
        <div className="library-header-actions">
          <strong>{profiles.length} 套抬头</strong>
          <input ref={importRef} className="visually-hidden" type="file" accept="application/json,.json" onChange={(event) => void importFile(event.target.files?.[0])} />
          <button ref={importTriggerRef} className="button ghost" type="button" onClick={() => importRef.current?.click()}><Upload size={16} />导入抬头</button>
          <button className="button primary" type="button" onClick={() => setEditing(emptyProfile())}><Plus size={16} />新建抬头</button>
        </div>
      </div>
      {notice ? <div className="settings-notice" role="status"><Check size={16} />{notice}</div> : null}
      <div className="profile-list">
        {profiles.map((profile) => (
          <article className="profile-row" key={profile.id}>
            <div className="profile-logo-preview">
              {profile.logoDataUrl || profile.logoMediaId ? <StoredMediaImage image={profileLogoImage(profile)} alt="" /> : <Building2 size={22} />}
            </div>
            <div className="profile-main">
              <div><strong>{profile.name}</strong><span className="default-mark">v{profile.version ?? 1}</span>{profile.isDefault ? <span className="default-mark"><Star size={13} />默认</span> : null}</div>
              <p>{profile.companyName}</p>
              <span>{profile.bankName || '未填写银行'} · {profile.currency} · {profile.accountNo || '未填写账号'}</span>
            </div>
            <div className="profile-actions">
              {!profile.isDefault ? <button className="button quiet" type="button" onClick={() => onSetDefault(profile.id)}><Star size={15} />设为默认</button> : null}
              <button className="icon-button" type="button" title="编辑" onClick={() => setEditing({ ...profile })}><Pencil size={16} /></button>
              <button className="icon-button" type="button" title="复制" onClick={() => setEditing({ ...profile, id: createProfileId(), name: `${profile.name} 副本`, isDefault: false })}><Copy size={16} /></button>
              <button className="icon-button" type="button" title="导出" onClick={() => void exportProfile(profile)}><Download size={16} /></button>
              <button className="icon-button danger" type="button" title="删除" disabled={profiles.length <= 1} onClick={() => { if (window.confirm(`确定删除“${profile.name}”吗？已保存报价不会受影响。`)) onDelete(profile.id); }}><Trash2 size={16} /></button>
            </div>
          </article>
        ))}
      </div>
      {editing ? <ProfileEditor profile={editing} onClose={() => setEditing(undefined)} onSave={(profile) => { onSave(profile); setEditing(undefined); setNotice('公司抬头已保存。'); }} /> : null}
      {pendingImport ? <div className="dialog-layer" role="presentation">
        <button className="dialog-backdrop" type="button" aria-label="取消导入" onClick={closePendingImport} />
        <section className="category-dialog pi-action-dialog" role="dialog" aria-modal="true" aria-labelledby="profile-import-title">
          <header><div><Upload size={20} /><div><h2 id="profile-import-title">发现同名公司抬头</h2><p>“{pendingImport.name}”已存在。请选择如何处理本次导入。</p></div></div></header>
          <footer><button ref={importCancelRef} className="button ghost" type="button" onClick={closePendingImport}>取消导入</button><button ref={importCopyRef} className="button quiet" type="button" onClick={() => { onImport(pendingImport, false); closePendingImport(); setNotice('公司抬头已另存为导入副本。'); }}>另存副本</button><button ref={importOverwriteRef} className="button primary" type="button" onClick={() => { onImport(pendingImport, true); closePendingImport(); setNotice('同名公司抬头已更新。'); }}>覆盖现有</button></footer>
        </section>
      </div> : null}
    </section>
  );
}

function ProfileEditor({
  profile,
  onClose,
  onSave,
}: {
  profile: QuoteProfile;
  onClose: () => void;
  onSave: (profile: QuoteProfile) => void;
}) {
  const [form, setForm] = useState(profile);
  const [error, setError] = useState('');
  const logoRef = useRef<HTMLInputElement>(null);
  useEffect(() => setForm(profile), [profile]);
  const update = (field: keyof QuoteProfile, value: string | boolean) =>
    setForm((current) => ({ ...current, [field]: value }));

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim() || !form.companyName.trim() || !form.beneficiary.trim()) {
      setError('请填写模板名称、公司英文名称和收款人名称。');
      return;
    }
    onSave(form);
  };

  const loadLogo = async (file?: File) => {
    if (!file) return;
    try {
      const image = await imageFileToQuoteImage(file);
      setForm((current) => ({
        ...current,
        logoDataUrl: image.dataUrl ?? '',
        logoMediaId: image.mediaId,
        logoMimeType: image.mimeType,
        logoFileName: image.fileName,
        logoByteSize: image.byteSize,
      }));
      setError('');
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Logo 读取失败。');
    }
  };

  return (
    <div className="dialog-layer" role="presentation">
      <button className="dialog-backdrop" type="button" aria-label="关闭" onClick={onClose} />
      <aside className="management-drawer profile-editor" role="dialog" aria-modal="true" aria-label="编辑公司抬头">
        <header><div><h2>编辑公司抬头</h2><p>公司资料与收款信息将整体用于报价、PI、CI 和装箱单。</p></div><button className="icon-button" type="button" onClick={onClose} title="关闭"><X size={18} /></button></header>
        <form className="drawer-form" onSubmit={save}>
          <div className="form-section-title"><Building2 size={17} /><strong>公司信息</strong></div>
          <div className="drawer-form-grid">
            <label className="field-full">抬头名称 *<input value={form.name} onChange={(event) => update('name', event.target.value)} /></label>
            <label>公司英文名称 *<input value={form.companyName} onChange={(event) => update('companyName', event.target.value)} /></label>
            <label>公司中文名称<input value={form.companyNameZh} onChange={(event) => update('companyNameZh', event.target.value)} /></label>
            <label>网站<input value={form.website} onChange={(event) => update('website', event.target.value)} /></label>
            <label>联系人<input value={form.contactName} onChange={(event) => update('contactName', event.target.value)} /></label>
            <label>邮箱<input type="email" value={form.email} onChange={(event) => update('email', event.target.value)} /></label>
            <label>电话<input value={form.phone} onChange={(event) => update('phone', event.target.value)} /></label>
            <label className="field-full">地址<textarea rows={3} value={form.address} onChange={(event) => update('address', event.target.value)} /></label>
            <label className="field-full">公司 Logo
              <div className="logo-upload-row">
                <input ref={logoRef} className="visually-hidden" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void loadLogo(event.target.files?.[0])} />
                {form.logoDataUrl || form.logoMediaId ? <StoredMediaImage image={profileLogoImage(form)} alt="当前 Logo" /> : <span><Building2 size={22} /></span>}
                <button className="button ghost" type="button" onClick={() => logoRef.current?.click()}><Upload size={16} />{form.logoDataUrl || form.logoMediaId ? '替换 Logo' : '上传 Logo'}</button>
                {form.logoDataUrl || form.logoMediaId ? <button className="button quiet" type="button" onClick={() => setForm((current) => ({ ...current, logoDataUrl: '', logoMediaId: undefined, logoMimeType: undefined, logoFileName: undefined, logoByteSize: undefined }))}>移除</button> : null}
              </div>
            </label>
          </div>
          <div className="form-section-title"><Landmark size={17} /><strong>收款信息</strong></div>
          <div className="drawer-form-grid">
            <label className="field-full">收款人名称 *<input value={form.beneficiary} onChange={(event) => update('beneficiary', event.target.value)} /></label>
            <label>银行名称<input value={form.bankName} onChange={(event) => update('bankName', event.target.value)} /></label>
            <label>币种<input value={form.currency} onChange={(event) => update('currency', event.target.value)} /></label>
            <label>SWIFT / BIC<input value={form.swiftCode} onChange={(event) => update('swiftCode', event.target.value)} /></label>
            <label>银行账号<input value={form.accountNo} onChange={(event) => update('accountNo', event.target.value)} /></label>
            <label className="field-full">银行地址<input value={form.bankAddress} onChange={(event) => update('bankAddress', event.target.value)} /></label>
            <label className="field-full">附加付款说明<textarea rows={3} value={form.paymentNote} onChange={(event) => update('paymentNote', event.target.value)} /></label>
            <label className="checkbox-field field-full"><input type="checkbox" checked={form.isDefault} onChange={(event) => update('isDefault', event.target.checked)} />设为新报价默认公司抬头</label>
          </div>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <footer className="drawer-footer"><button className="button ghost" type="button" onClick={onClose}>取消</button><button className="button primary" type="submit"><Save size={16} />保存模板</button></footer>
        </form>
      </aside>
    </div>
  );
}

export function PersonalSettings({
  profiles,
  categories,
  preferences,
  currentUser,
  onChange,
  onUserProfileChange,
  onApply,
}: {
  profiles: QuoteProfile[];
  categories: ProductCategory[];
  preferences: AppPreferences;
  currentUser: CurrentUserProfile;
  onChange: (patch: Partial<AppPreferences>) => void;
  onUserProfileChange: (profile: CurrentUserProfile) => void;
  onApply: (data: PersonalSettingsPackage, overwrite: boolean) => void;
}) {
  const [paymentTerm, setPaymentTerm] = useState('');
  const [tradeTerm, setTradeTerm] = useState('');
  const [pendingImport, setPendingImport] = useState<PersonalSettingsPackage>();
  const [notice, setNotice] = useState('');
  const importRef = useRef<HTMLInputElement>(null);
  const languages: Array<{ value: QuoteLanguage; label: string }> = [
    { value: 'en', label: '英语' },
    { value: 'es', label: '西班牙语' },
    { value: 'fr', label: '法语' },
    { value: 'ar', label: '阿拉伯语' },
  ];

  const exportSettings = async () => {
    try {
      const payload: PersonalSettingsPackage = {
        type: 'hyj-personal-settings',
        version: 2,
        exportedAt: new Date().toISOString(),
        profiles: await hydratePortableProfiles(profiles),
        categories,
        preferences,
        currentUser,
      };
      downloadJson('外贸报价系统-个性化设置.json', payload);
      setNotice('个性化设置包已导出，不包含客户、产品和报价。');
    } catch (error) {
      setNotice(error instanceof Error ? `个性化设置导出失败：${error.message}` : '个性化设置导出失败。');
    }
  };

  const readSettings = async (file?: File) => {
    if (!file) return;
    try {
      const payload = await readJsonFile<unknown>(file);
      if (!isPersonalSettingsPackage(payload)) throw new Error('这个文件不是有效的个性化设置包。');
      setPendingImport(payload);
      setNotice('');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '设置包导入失败。');
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  };

  const apply = (overwrite: boolean) => {
    if (!pendingImport) return;
    onApply(pendingImport, overwrite);
    setPendingImport(undefined);
    setNotice(overwrite ? '设置已导入，同名内容已覆盖。' : '设置已合并导入。');
  };

  return (
    <section className="library-panel personal-settings">
      <div className="library-header"><div><h1>个性化设置</h1><p>管理默认选项，并将自己的设置快速复制到其他电脑。</p></div><div className="library-header-actions"><input ref={importRef} className="visually-hidden" type="file" accept="application/json,.json" onChange={(event) => void readSettings(event.target.files?.[0])} /><button className="button ghost" type="button" onClick={() => importRef.current?.click()}><Upload size={16} />导入设置</button><button className="button primary" type="button" onClick={() => void exportSettings()}><Download size={16} />一键导出个性化设置</button></div></div>
      {notice ? <div className="settings-notice" role="status"><FileJson size={16} />{notice}</div> : null}
      <div className="settings-sections">
        <AppearanceSettings preferences={preferences} onChange={onChange} />
        <UserProfileSettings profile={currentUser} onSave={onUserProfileChange} />
        <section><h2>报价默认值</h2><div className="settings-form-grid"><label>默认报价语言<select value={preferences.defaultLanguage} onChange={(event) => onChange({ defaultLanguage: event.target.value as QuoteLanguage })}>{languages.map((language) => <option key={language.value} value={language.value}>{language.label}</option>)}</select></label><label>默认公司抬头<select value={preferences.defaultProfileId} onChange={(event) => onChange({ defaultProfileId: event.target.value })}>{profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}</select></label><label className="checkbox-field"><input type="checkbox" checked={preferences.showChineseDescription} onChange={(event) => onChange({ showChineseDescription: event.target.checked })} />报价编辑时显示中文描述</label></div></section>
        <section><h2>付款条款</h2><div className="setting-tags">{preferences.paymentTerms.map((term) => <span key={term}>{term}<button type="button" title="删除" disabled={preferences.paymentTerms.length <= 1} onClick={() => onChange({ paymentTerms: preferences.paymentTerms.filter((item) => item !== term) })}><X size={13} /></button></span>)}</div><div className="setting-add"><input placeholder="新增付款条款" value={paymentTerm} onChange={(event) => setPaymentTerm(event.target.value)} /><button className="button ghost" type="button" onClick={() => { const value = paymentTerm.trim(); if (value && !preferences.paymentTerms.includes(value)) onChange({ paymentTerms: [...preferences.paymentTerms, value] }); setPaymentTerm(''); }}><Plus size={16} />添加</button></div></section>
        <section><h2>贸易条款</h2><div className="setting-tags">{preferences.tradeTerms.map((term) => <span key={term}>{term}<button type="button" title="删除" disabled={preferences.tradeTerms.length <= 1} onClick={() => onChange({ tradeTerms: preferences.tradeTerms.filter((item) => item !== term) })}><X size={13} /></button></span>)}</div><div className="setting-add"><input placeholder="新增贸易条款" value={tradeTerm} onChange={(event) => setTradeTerm(event.target.value.toUpperCase())} /><button className="button ghost" type="button" onClick={() => { const value = tradeTerm.trim(); if (value && !preferences.tradeTerms.includes(value)) onChange({ tradeTerms: [...preferences.tradeTerms, value] }); setTradeTerm(''); }}><Plus size={16} />添加</button></div></section>
      </div>
      <div className="privacy-note"><strong>设置包不包含业务数据</strong><span>不会导出客户、产品、报价、报价图片或跟进记录。</span></div>
      {pendingImport ? (
        <div className="dialog-layer" role="presentation"><button className="dialog-backdrop" type="button" aria-label="关闭" onClick={() => setPendingImport(undefined)} /><section className="import-summary-dialog" role="dialog" aria-modal="true" aria-label="导入设置摘要"><header><div><FileJson size={21} /><div><h2>确认导入个性化设置</h2><p>导入前请核对数据包内容。</p></div></div><button className="icon-button" type="button" onClick={() => setPendingImport(undefined)} title="关闭"><X size={18} /></button></header><div className="import-summary-grid"><div><span>公司抬头模板</span><strong>{pendingImport.profiles.length}</strong></div><div><span>产品类目</span><strong>{pendingImport.categories.length}</strong></div><div><span>付款条款</span><strong>{pendingImport.preferences.paymentTerms.length}</strong></div><div><span>贸易条款</span><strong>{pendingImport.preferences.tradeTerms.length}</strong></div></div><p className="privacy-note">此数据包不含客户、产品和报价。</p><footer><button className="button ghost" type="button" onClick={() => apply(false)}>合并导入</button><button className="button primary" type="button" onClick={() => apply(true)}>覆盖同名设置</button></footer></section></div>
      ) : null}
    </section>
  );
}
