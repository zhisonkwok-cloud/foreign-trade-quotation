import { saveExport } from '../utils/exportFiles';
import { Check, DatabaseBackup, Download, FileJson, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import type {
  AppPreferences,
  Customer,
  CurrentUserProfile,
  DocumentTrashItem,
  Product,
  ProductCategory,
  Quote,
  QuoteLanguage,
  QuoteProfile,
  QuoteProfileVersion,
  RuleSet,
  ShippingDocument,
} from '../types';
import {
  downloadJson,
  isBusinessDataPackage,
  readJsonFile,
  type BusinessDataPackage,
} from '../utils/dataPackages';
import { hydratePortableBusinessData } from '../utils/portableBackupMedia';
import { addBusinessDataIntegrity, verifyBusinessDataIntegrity } from '../utils/dataPackageIntegrity';

interface DataBackupCenterProps {
  customers: Customer[];
  products: Product[];
  categories: ProductCategory[];
  quotes: Quote[];
  shippingDocuments: ShippingDocument[];
  trash: DocumentTrashItem[];
  profiles: QuoteProfile[];
  profileVersions: QuoteProfileVersion[];
  ruleSets: RuleSet[];
  preferences: AppPreferences;
  quoteLanguage: QuoteLanguage;
  currentUser: CurrentUserProfile;
  onRestore: (data: BusinessDataPackage) => void | Promise<void>;
}

const backupFileName = () => {
  const now = new Date();
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((value) => String(value).padStart(2, '0'))
    .join('');
  return `外贸报价系统-完整数据备份-${date}.hyj.json`;
};

export function DataBackupCenter({
  customers,
  products,
  categories,
  quotes,
  shippingDocuments,
  trash,
  profiles,
  profileVersions,
  ruleSets,
  preferences,
  quoteLanguage,
  currentUser,
  onRestore,
}: DataBackupCenterProps) {
  const importRef = useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<BusinessDataPackage>();
  const [notice, setNotice] = useState('');

  const exportAll = async () => {
    const payload: BusinessDataPackage = {
      type: 'hyj-business-data',
      version: 5,
      appVersion: '2.0.0-beta.3',
      dataVersion: 5,
      exportedAt: new Date().toISOString(),
      customers,
      products,
      categories,
      quotes,
      profiles,
      profileVersions,
      ruleSets,
      preferences,
      quoteLanguage,
      currentUser,
      shippingDocuments,
      trash,
    };
    try {
      const complete = await addBusinessDataIntegrity(await hydratePortableBusinessData(payload));
      await saveExport(new Blob([JSON.stringify(complete,null,2)],{type:'application/json'}),backupFileName());
      setNotice('完整数据包已导出，请妥善保存。');
    } catch (error) {
      setNotice(error instanceof Error ? `完整数据包导出失败：${error.message}` : '完整数据包导出失败。');
    }
  };

  const readBackup = async (file?: File) => {
    if (!file) return;
    try {
      const payload = await readJsonFile<unknown>(file);
      if (!isBusinessDataPackage(payload)) throw new Error('这个文件不是有效的外贸报价系统完整数据包。');
      await verifyBusinessDataIntegrity(payload);
      setPendingImport(payload);
      setNotice('');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '完整数据包读取失败。');
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  };

  const restore = async () => {
    if (!pendingImport) return;
    try {
      await onRestore(pendingImport);
      setPendingImport(undefined);
      setNotice('完整数据已恢复，并正在写入当前电脑。');
    } catch (error) {
      setNotice(error instanceof Error ? `恢复前保护失败：${error.message}` : '恢复前保护失败，未替换当前数据。');
    }
  };

  return (
    <section className="library-panel data-backup-center">
      <div className="library-header">
        <div><h1>数据备份与迁移</h1><p>将本机业务资料完整复制到其他 Mac 或 Windows 电脑。</p></div>
        <div className="library-header-actions">
          <input ref={importRef} className="visually-hidden" type="file" accept="application/json,.json,.hyj" onChange={(event) => void readBackup(event.target.files?.[0])} />
          <button className="button ghost" type="button" onClick={() => importRef.current?.click()}><Upload size={16} />导入完整数据</button>
          <button className="button primary" type="button" onClick={() => void exportAll()}><Download size={16} />导出完整数据</button>
        </div>
      </div>

      {notice ? <div className="settings-notice" role="status"><Check size={16} />{notice}</div> : null}

      <div className="backup-summary" aria-label="本机数据摘要">
        <div><span>客户</span><strong>{customers.length}</strong></div>
        <div><span>产品</span><strong>{products.length}</strong></div>
        <div><span>类目</span><strong>{categories.length}</strong></div>
        <div><span>报价与 PI</span><strong>{quotes.length}</strong></div>
        <div><span>CI / 装箱单</span><strong>{shippingDocuments.length}</strong></div>
        <div><span>报价主体</span><strong>{profiles.length}</strong></div>
        <div><span>回收站</span><strong>{trash.length}</strong></div>
      </div>

      <div className="backup-guidance">
        <DatabaseBackup size={24} />
        <div><strong>建议每周导出一次完整数据</strong><p>数据包包含报价图片和模板。导入另一台电脑时会替换那台电脑现有的业务数据。</p></div>
      </div>

      {pendingImport ? (
        <div className="dialog-layer" role="presentation">
          <button className="dialog-backdrop" type="button" aria-label="关闭" onClick={() => setPendingImport(undefined)} />
          <section className="import-summary-dialog" role="dialog" aria-modal="true" aria-label="导入完整数据摘要">
            <header><div><FileJson size={21} /><div><h2>确认恢复完整数据</h2><p>恢复后将替换当前电脑中的客户、产品、报价和设置。</p></div></div><button className="icon-button" type="button" onClick={() => setPendingImport(undefined)} title="关闭"><X size={18} /></button></header>
            <div className="import-summary-grid">
              <div><span>客户</span><strong>{pendingImport.customers.length}</strong></div>
              <div><span>产品</span><strong>{pendingImport.products.length}</strong></div>
              <div><span>报价</span><strong>{pendingImport.quotes.length}</strong></div>
              <div><span>CI / 装箱单</span><strong>{pendingImport.shippingDocuments?.length ?? 0}</strong></div>
              <div><span>报价主体</span><strong>{pendingImport.profiles.length}</strong></div>
              <div><span>回收站</span><strong>{pendingImport.trash?.length ?? 0}</strong></div>
            </div>
            <p className="privacy-note">备份时间：{new Date(pendingImport.exportedAt).toLocaleString('zh-CN')}</p>
            <footer><button className="button ghost" type="button" onClick={() => setPendingImport(undefined)}>取消</button><button className="button primary" type="button" onClick={() => void restore()}>确认恢复</button></footer>
          </section>
        </div>
      ) : null}
    </section>
  );
}
