import { invoke } from '@tauri-apps/api/core';
import type {
  AppPreferences,
  CurrentUserProfile,
  Customer,
  DocumentTrashItem,
  Product,
  ProductCategory,
  Quote,
  QuoteLanguage,
  QuoteLineImage,
  QuoteProfile,
  QuoteProfileVersion,
  RuleSet,
  QuoteProfileSnapshot,
  ShippingDocument,
} from '../types';
import { persistDesktopImage } from './desktopMedia';
import { isDesktopRuntime } from './desktopRuntime';
import { lineImages } from './lineImages';

export interface DesktopAppData {
  customers: Customer[];
  products: Product[];
  categories: ProductCategory[];
  quotes: Quote[];
  profiles: QuoteProfile[];
  profileVersions: QuoteProfileVersion[];
  ruleSets: RuleSet[];
  preferences: AppPreferences;
  currentUser: CurrentUserProfile;
  quoteLanguage: QuoteLanguage;
  shippingDocuments: ShippingDocument[];
  trash: DocumentTrashItem[];
}

interface DesktopMediaCatalogEntry {
  mediaId: string;
  fileName: string;
  mimeType: string;
  byteSize?: number;
}

export type DesktopSaveFailure = 'storage-full' | 'permission' | 'database' | 'unknown';

export class DesktopStorageError extends Error {
  constructor(
    readonly kind: DesktopSaveFailure,
    message: string,
  ) {
    super(message);
    this.name = 'DesktopStorageError';
  }
}

let saveQueue = Promise.resolve();

const classifyStorageError = (error: unknown): DesktopStorageError => {
  const detail = error instanceof Error ? error.message : String(error ?? '未知错误');
  const normalized = detail.toLowerCase();
  if (normalized.includes('full') || normalized.includes('disk') || normalized.includes('space')) {
    return new DesktopStorageError('storage-full', '本机磁盘空间不足，未写入本次修改。请释放空间后重试。');
  }
  if (normalized.includes('permission') || normalized.includes('access denied') || normalized.includes('not permitted')) {
    return new DesktopStorageError('permission', '应用数据目录没有写入权限，未写入本次修改。');
  }
  if (normalized.includes('sqlite') || normalized.includes('database') || normalized.includes('transaction') || normalized.includes('constraint') || normalized.includes('locked')) {
    return new DesktopStorageError('database', detail.startsWith('本机') ? detail : `本机数据库未能完成保存：${detail}`);
  }
  return new DesktopStorageError('unknown', detail.startsWith('本机') ? detail : `本机保存失败：${detail}`);
};

const requireDesktopRuntime = () => {
  if (!isDesktopRuntime()) throw new DesktopStorageError('unknown', '当前不是桌面应用运行环境。');
};

const persistImageReference = async (image?: QuoteLineImage) =>
  image?.dataUrl ? persistDesktopImage(image) : image;

const persistProfileLogo = async <T extends QuoteProfile | QuoteProfileSnapshot>(profile: T): Promise<T> => {
  if (!profile.logoDataUrl) return profile;
  const image = await persistDesktopImage({
    dataUrl: profile.logoDataUrl,
    fileName: profile.logoFileName || 'company-logo',
    mimeType: profile.logoMimeType || 'image/png',
    byteSize: profile.logoByteSize,
  });
  return {
    ...profile,
    logoDataUrl: '',
    logoMediaId: image.mediaId,
    logoMimeType: image.mimeType,
    logoFileName: image.fileName,
    logoByteSize: image.byteSize,
  };
};

const persistQuoteMedia = async (quote: Quote): Promise<Quote> => ({
  ...quote,
  profileSnapshot: await persistProfileLogo(quote.profileSnapshot),
  lines: await Promise.all(quote.lines.map(async (line) => ({
    ...line,
    image: await persistImageReference(line.image),
    images: line.images ? await Promise.all(line.images.map(async image => (await persistImageReference(image))!)) : undefined,
  }))),
});

const persistShippingMedia = async (document: ShippingDocument): Promise<ShippingDocument> => ({
  ...document,
  profileSnapshot: await persistProfileLogo(document.profileSnapshot),
  ciLines: await Promise.all(document.ciLines.map(async (line) => ({
    ...line,
    image: await persistImageReference(line.image),
    images: line.images ? await Promise.all(line.images.map(async image => (await persistImageReference(image))!)) : undefined,
  }))),
});

const persistDesktopMediaReferences = async (data: DesktopAppData): Promise<DesktopAppData> => ({
  ...data,
  profiles: await Promise.all(data.profiles.map(persistProfileLogo)),
  profileVersions: await Promise.all(data.profileVersions.map(async v => ({...v, snapshot: await persistProfileLogo(v.snapshot)}))),
  quotes: await Promise.all(data.quotes.map(persistQuoteMedia)),
  shippingDocuments: await Promise.all(data.shippingDocuments.map(persistShippingMedia)),
  trash: await Promise.all(data.trash.map(async (item) => ({
    ...item,
    quotes: await Promise.all(item.quotes.map(persistQuoteMedia)),
    shippingDocuments: await Promise.all(item.shippingDocuments.map(persistShippingMedia)),
  }))),
});

const collectMedia = (data: DesktopAppData): DesktopMediaCatalogEntry[] => {
  const references = new Map<string, DesktopMediaCatalogEntry>();
  const add = (image?: QuoteLineImage) => {
    if (image?.mediaId) {
      references.set(image.mediaId, {
        mediaId: image.mediaId,
        fileName: image.fileName,
        mimeType: image.mimeType,
        byteSize: image.byteSize,
      });
    }
  };
  const addProfile = (profile: QuoteProfile | QuoteProfileSnapshot) => add(profile.logoMediaId ? {
    mediaId: profile.logoMediaId,
    fileName: profile.logoFileName || 'company-logo',
    mimeType: profile.logoMimeType || 'image/png',
    byteSize: profile.logoByteSize,
  } : undefined);
  const addQuote = (quote: Quote) => {
    addProfile(quote.profileSnapshot);
    quote.lines.forEach((line) => lineImages(line).forEach(add));
  };
  const addShipping = (document: ShippingDocument) => {
    addProfile(document.profileSnapshot);
    document.ciLines.forEach((line) => lineImages(line).forEach(add));
  };
  data.profiles.forEach(addProfile);
  data.profileVersions.forEach(v => addProfile(v.snapshot));
  data.quotes.forEach(addQuote);
  data.shippingDocuments.forEach(addShipping);
  data.trash.forEach((item) => {
    item.quotes.forEach(addQuote);
    item.shippingDocuments.forEach(addShipping);
  });
  return [...references.values()];
};

export const saveDesktopAppData = async (data: DesktopAppData) => {
  requireDesktopRuntime();
  try {
    const normalizedData = await persistDesktopMediaReferences(data);
    await invoke('save_desktop_data', {
      data: normalizedData,
      media: collectMedia(normalizedData),
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    throw classifyStorageError(error);
  }
};

export const queueDesktopAppDataSave = (data: DesktopAppData) => {
  const task = saveQueue
    .catch(() => undefined)
    .then(() => saveDesktopAppData(data));
  saveQueue = task.then(() => undefined, () => undefined);
  return task;
};

export const recordDesktopRecoveryPoint = async ({
  id,
  reason,
  createdAt,
  snapshotPath,
  mediaManifest,
}: {
  id: string;
  reason: string;
  createdAt: string;
  snapshotPath: string;
  mediaManifest: string;
}) => {
  requireDesktopRuntime();
  try {
    await invoke('record_desktop_recovery_point', { id, reason, createdAt, snapshotPath, mediaManifest });
  } catch (error) {
    throw classifyStorageError(error);
  }
};

export const removeDesktopRecoveryPointRecords = async (ids: string[]) => {
  if (!ids.length) return;
  requireDesktopRuntime();
  try {
    await invoke('remove_desktop_recovery_point_records', { ids });
  } catch (error) {
    throw classifyStorageError(error);
  }
};

export const loadDesktopAppData = async (): Promise<DesktopAppData | undefined> => {
  requireDesktopRuntime();
  try {
    const data = await invoke<DesktopAppData | null>('load_desktop_data');
    return data ?? undefined;
  } catch (error) {
    throw classifyStorageError(error);
  }
};
