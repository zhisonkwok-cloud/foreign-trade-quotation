import type {
  AppPreferences,
  CurrentUserProfile,
  Customer,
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

export interface ProfilePackage {
  type: 'hyj-quote-profile';
  version: 1;
  exportedAt: string;
  profile: QuoteProfile;
}

export interface PersonalSettingsPackage {
  type: 'hyj-personal-settings';
  version: 1 | 2;
  exportedAt: string;
  profiles: QuoteProfile[];
  categories: ProductCategory[];
  preferences: AppPreferences;
  currentUser?: CurrentUserProfile;
}

export interface BusinessDataPackage {
  type: 'hyj-business-data';
  version: 1 | 2 | 3 | 4 | 5;
  appVersion?: string;
  dataVersion?: number;
  exportedAt: string;
  customers: Customer[];
  products: Product[];
  categories: ProductCategory[];
  quotes: Quote[];
  profiles: QuoteProfile[];
  profileVersions?: QuoteProfileVersion[];
  ruleSets?: RuleSet[];
  preferences: AppPreferences;
  quoteLanguage: QuoteLanguage;
  currentUser?: CurrentUserProfile;
  shippingDocuments?: ShippingDocument[];
  trash?: DocumentTrashItem[];
  integrity?: {
    algorithm: 'SHA-256';
    hash: string;
  };
}

export const downloadJson = (name: string, payload: unknown) => {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
};

export const readJsonFile = async <T>(file: File): Promise<T> => {
  try {
    return JSON.parse(await file.text()) as T;
  } catch {
    throw new Error('无法读取数据包，请确认文件为本系统导出的 JSON 文件。');
  }
};

export const isProfilePackage = (value: unknown): value is ProfilePackage => {
  const item = value as Partial<ProfilePackage>;
  return item?.type === 'hyj-quote-profile' && item.version === 1 && Boolean(item.profile?.name);
};

export const isPersonalSettingsPackage = (value: unknown): value is PersonalSettingsPackage => {
  const item = value as Partial<PersonalSettingsPackage>;
  return item?.type === 'hyj-personal-settings'
    && [1, 2].includes(item.version ?? 0)
    && Array.isArray(item.profiles)
    && Array.isArray(item.categories)
    && Boolean(item.preferences);
};

export const isBusinessDataPackage = (value: unknown): value is BusinessDataPackage => {
  const item = value as Partial<BusinessDataPackage>;
  return item?.type === 'hyj-business-data'
    && [1, 2, 3, 4, 5].includes(item.version ?? 0)
    && Array.isArray(item.customers)
    && Array.isArray(item.products)
    && Array.isArray(item.categories)
    && Array.isArray(item.quotes)
    && Array.isArray(item.profiles)
    && Boolean(item.preferences)
    && ['en', 'es', 'fr', 'ar'].includes(item.quoteLanguage ?? '');
};
