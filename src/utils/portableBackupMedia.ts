import type {
  DocumentTrashItem,
  Quote,
  QuoteLine,
  QuoteProfile,
  QuoteProfileSnapshot,
  ShippingDocument,
} from '../types';
import type { BusinessDataPackage } from './dataPackages';
import { readDesktopImageDataUrl } from './desktopMedia';

const hydrateLine = async <T extends QuoteLine>(line: T): Promise<T> => {
  const hydrate = async (image: NonNullable<QuoteLine['image']>) => {
    const dataUrl = await readDesktopImageDataUrl(image);
    if (!dataUrl) throw new Error('备份缺少产品图片，请先恢复图片后重试。');
    return {...image, dataUrl};
  };
  return {...line, image: line.image ? await hydrate(line.image) : undefined,
    images: line.images ? await Promise.all(line.images.map(hydrate)) : undefined};
};

export const hydratePortableProfile = async <T extends QuoteProfile | QuoteProfileSnapshot>(profile: T): Promise<T> => {
  if (!profile.logoMediaId || profile.logoDataUrl) return profile;
  const logoDataUrl = await readDesktopImageDataUrl({
    mediaId: profile.logoMediaId,
    fileName: profile.logoFileName || 'company-logo',
    mimeType: profile.logoMimeType || 'image/png',
    byteSize: profile.logoByteSize,
  });
  return { ...profile, logoDataUrl: logoDataUrl ?? '' };
};

const hydrateQuote = async (quote: Quote): Promise<Quote> => ({
  ...quote,
  profileSnapshot: await hydratePortableProfile(quote.profileSnapshot),
  lines: await Promise.all(quote.lines.map(hydrateLine)),
});

const hydrateShippingDocument = async (document: ShippingDocument): Promise<ShippingDocument> => ({
  ...document,
  profileSnapshot: await hydratePortableProfile(document.profileSnapshot),
  ciLines: await Promise.all(document.ciLines.map(hydrateLine)),
});

export const hydratePortableProfiles = (profiles: QuoteProfile[]) => Promise.all(profiles.map(hydratePortableProfile));

export const hydratePortableBusinessData = async (data: BusinessDataPackage): Promise<BusinessDataPackage> => ({
  ...data,
  profiles: await hydratePortableProfiles(data.profiles),
  quotes: await Promise.all(data.quotes.map(hydrateQuote)),
  profileVersions: await Promise.all((data.profileVersions ?? []).map(async v => ({...v, snapshot: await hydratePortableProfile(v.snapshot)}))),
  shippingDocuments: await Promise.all((data.shippingDocuments ?? []).map(hydrateShippingDocument)),
  trash: await Promise.all((data.trash ?? []).map(async (item): Promise<DocumentTrashItem> => ({
    ...item,
    quotes: await Promise.all(item.quotes.map(hydrateQuote)),
    shippingDocuments: await Promise.all(item.shippingDocuments.map(hydrateShippingDocument)),
  }))),
});
