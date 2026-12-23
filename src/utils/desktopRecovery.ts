import { BaseDirectory } from '@tauri-apps/api/path';
import { mkdir, readDir, remove, writeTextFile } from '@tauri-apps/plugin-fs';
import { recordDesktopRecoveryPoint, removeDesktopRecoveryPointRecords, type DesktopAppData } from './desktopStorage';
import { isDesktopRuntime } from './desktopRuntime';

import { lineImages } from './lineImages';

const recoveryDirectory = 'recovery';
const maxRecoveryPoints = 14;
const autoRecoveryIntervalMs = 15 * 60 * 1000;
let lastAutomaticRecoveryAt = 0;

const recoveryFileName = (reason: string) => {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  return `${recoveryDirectory}/${timestamp}-${reason}.json`;
};

const mediaIdsFor = (data: DesktopAppData) => {
  const mediaIds = new Set<string>();
  const addProfile = (profile: { logoMediaId?: string }) => {
    if (profile.logoMediaId) mediaIds.add(profile.logoMediaId);
  };
  const addQuote = (quote: DesktopAppData['quotes'][number]) => {
    addProfile(quote.profileSnapshot);
    quote.lines.forEach((line) => { lineImages(line).forEach(image => { if (image.mediaId) mediaIds.add(image.mediaId); }); });
  };
  const addShipping = (document: DesktopAppData['shippingDocuments'][number]) => {
    addProfile(document.profileSnapshot);
    document.ciLines.forEach((line) => { lineImages(line).forEach(image => { if (image.mediaId) mediaIds.add(image.mediaId); }); });
  };
  data.profiles.forEach(addProfile);
  data.profileVersions.forEach(v => addProfile(v.snapshot));
  data.quotes.forEach(addQuote);
  data.shippingDocuments.forEach(addShipping);
  data.trash.forEach((item) => {
    item.quotes.forEach(addQuote);
    item.shippingDocuments.forEach(addShipping);
  });
  return [...mediaIds];
};

const trimRecoveryPoints = async () => {
  const entries = await readDir(recoveryDirectory, { baseDir: BaseDirectory.AppData });
  const oldEntries = entries
    .filter((entry) => entry.name.endsWith('.json'))
    .sort((left, right) => left.name.localeCompare(right.name))
    .slice(0, -maxRecoveryPoints);
  await Promise.all(oldEntries.map((entry) => remove(`${recoveryDirectory}/${entry.name}`, { baseDir: BaseDirectory.AppData })));
  await removeDesktopRecoveryPointRecords(oldEntries.map((entry) => entry.name.replace(/\.json$/, '')));
};

export const createDesktopRecoveryPoint = async (data: DesktopAppData, reason: string) => {
  if (!isDesktopRuntime()) return;
  const createdAt = new Date().toISOString();
  const snapshotPath = recoveryFileName(reason);
  const id = snapshotPath.split('/').pop()?.replace(/\.json$/, '') ?? `recovery-${Date.now()}`;
  await mkdir(recoveryDirectory, { baseDir: BaseDirectory.AppData, recursive: true });
  await writeTextFile(snapshotPath, JSON.stringify({
    version: 1,
    createdAt,
    reason,
    data,
  }), { baseDir: BaseDirectory.AppData });
  await recordDesktopRecoveryPoint({
    id,
    reason,
    createdAt,
    snapshotPath,
    mediaManifest: JSON.stringify(mediaIdsFor(data)),
  });
  await trimRecoveryPoints();
};

export const createAutomaticDesktopRecoveryPoint = async (data: DesktopAppData) => {
  const now = Date.now();
  if (now - lastAutomaticRecoveryAt < autoRecoveryIntervalMs) return;
  await createDesktopRecoveryPoint(data, 'automatic');
  lastAutomaticRecoveryAt = now;
};
