import type { QuoteLineImage } from '../types';
import { persistDesktopImage } from './desktopMedia';
import { isDesktopRuntime } from './desktopRuntime';

const BROWSER_MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const DESKTOP_MAX_IMAGE_SIZE = 25 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const readFileAsDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error('无法读取这张图片，请重新选择。'));
  reader.onload = () => resolve(String(reader.result ?? ''));
  reader.readAsDataURL(file);
});

export const imageFileToQuoteImage = async (file: File): Promise<QuoteLineImage> => {
  if (!SUPPORTED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('仅支持 PNG、JPEG 或 WebP 图片。');
  }
  const desktop = isDesktopRuntime();
  const maxSize = desktop ? DESKTOP_MAX_IMAGE_SIZE : BROWSER_MAX_IMAGE_SIZE;
  if (file.size > maxSize) {
    throw new Error(`图片不能超过 ${desktop ? 25 : 5}MB，请压缩后重试。`);
  }
  const source = await readFileAsDataUrl(file);
  await new Promise<void>((resolve, reject) => {
    const decoded = new Image();
    decoded.onload = () => decoded.naturalWidth * decoded.naturalHeight > 40_000_000
      ? reject(new Error('图片像素过大，请选择 4000 万像素以内的原图。')) : resolve();
    decoded.onerror = () => reject(new Error('无法解析图片，请选择有效的 PNG、JPEG 或 WebP。'));
    decoded.src = source;
  });
  // Store original bytes. Only the document layout scales the displayed image.
  const image = { dataUrl: source, mimeType: file.type, fileName: file.name, byteSize: file.size };
  return desktop ? persistDesktopImage(image) : image;
};

export const imageFileFromClipboard = (items: DataTransferItemList) => {
  for (const item of Array.from(items)) {
    if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile();
  }
  return null;
};
