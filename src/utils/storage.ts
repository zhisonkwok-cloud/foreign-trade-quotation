const STORAGE_VERSION = 2;
const SUPPORTED_STORAGE_VERSIONS = new Set([1, 2]);
const LEGACY_BACKUP_KEY = 'hyj-quotation-upgrade-backup-v1';

interface StoredRecords<T> {
  version: number;
  records: T[];
}

export const loadStoredRecords = <T>(key: string, fallback: T[]) => {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const stored = JSON.parse(raw) as StoredRecords<T>;
    return SUPPORTED_STORAGE_VERSIONS.has(stored.version) && Array.isArray(stored.records)
      ? stored.records
      : fallback;
  } catch {
    return fallback;
  }
};

export const createUpgradeBackup = (keys: string[]) => {
  try {
    if (window.localStorage.getItem(LEGACY_BACKUP_KEY)) return;
    const legacyEntries = keys
      .map((key) => [key, window.localStorage.getItem(key)] as const)
      .filter((entry) => entry[1]);
    if (!legacyEntries.length) return;
    window.localStorage.setItem(LEGACY_BACKUP_KEY, JSON.stringify({
      createdAt: new Date().toISOString(),
      appDataVersion: 1,
      entries: Object.fromEntries(legacyEntries),
    }));
  } catch {
    // 备份失败不会阻止界面启动，后续保存失败提示会引导用户导出完整数据包。
  }
};

export const saveStoredRecords = <T>(key: string, records: T[]) => {
  try {
    const payload: StoredRecords<T> = { version: STORAGE_VERSION, records };
    window.localStorage.setItem(key, JSON.stringify(payload));
    return true;
  } catch {
    // 某些受限的 file:// 环境会禁用 localStorage；界面仍可在当前会话使用。
    return false;
  }
};
