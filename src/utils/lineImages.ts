import type { QuoteLine, QuoteLineImage } from '../types';

// Legacy primary image remains readable; the array is authoritative for new multi-image lines.
export const lineImages = (line: Pick<QuoteLine, 'image' | 'images'>): QuoteLineImage[] =>
  line.images ?? (line.image ? [line.image] : []);
export const imagePatch = (images: QuoteLineImage[]): Pick<QuoteLine, 'image' | 'images'> =>
  ({ images, image: images[0] });
export const cloneLine = <T extends QuoteLine>(line: T): T => ({
  ...line, image: line.image ? {...line.image} : undefined,
  images: line.images?.map(image => ({...image})),
});
