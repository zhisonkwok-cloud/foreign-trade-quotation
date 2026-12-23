import { BaseDirectory } from '@tauri-apps/api/path';
import { exists, mkdir, readFile, writeFile } from '@tauri-apps/plugin-fs';
import type { QuoteLineImage } from '../types';
import { isDesktopRuntime } from './desktopRuntime';

const mediaDirectory = 'media';

const extensionForMimeType = (mimeType: string) => {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/jpeg') return 'jpg';
  return 'webp';
};

const dataUrlToBytes = (dataUrl: string) => {
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw new Error('图片数据格式无效，未写入本机媒体库。');
  const binary = window.atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return { bytes, mimeType: match[1] };
};

const bytesToDataUrl = (bytes: Uint8Array, mimeType: string) => new Promise<string>((resolve, reject) => {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const reader = new FileReader();
  reader.onerror = () => reject(new Error('无法读取本机媒体文件。'));
  reader.onload = () => resolve(String(reader.result ?? ''));
  reader.readAsDataURL(new Blob([copy.buffer], { type: mimeType }));
});

const digest = async (bytes: Uint8Array) => {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const hash = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(hash)).map((value) => value.toString(16).padStart(2, '0')).join('');
};

const mediaPath = (mediaId: string, mimeType: string) => `${mediaDirectory}/${mediaId}.${extensionForMimeType(mimeType)}`;

export const persistDesktopImage = async (image: QuoteLineImage): Promise<QuoteLineImage> => {
  if (!isDesktopRuntime() || !image.dataUrl) return image;
  const { bytes, mimeType } = dataUrlToBytes(image.dataUrl);
  const mediaId = await digest(bytes);
  const path = mediaPath(mediaId, mimeType);
  await mkdir(mediaDirectory, { baseDir: BaseDirectory.AppData, recursive: true });
  if (!await exists(path, { baseDir: BaseDirectory.AppData })) {
    await writeFile(path, bytes, { baseDir: BaseDirectory.AppData });
  }
  return { mediaId, fileName: image.fileName, mimeType, byteSize: bytes.byteLength };
};

export const readDesktopImageDataUrl = async (image?: QuoteLineImage) => {
  if (!image) return undefined;
  if (image.dataUrl) return image.dataUrl;
  if (!image.mediaId) return undefined;
  if (!isDesktopRuntime()) return undefined;
  const bytes = await readFile(mediaPath(image.mediaId, image.mimeType), { baseDir: BaseDirectory.AppData });
  return bytesToDataUrl(bytes, image.mimeType);
};

export const desktopImagePath = (image?: QuoteLineImage) => image?.mediaId
  ? mediaPath(image.mediaId, image.mimeType)
  : undefined;
