import { invoke } from '@tauri-apps/api/core';
import { isDesktopRuntime } from './desktopRuntime';
export const safeFilename = (s:string) => s.replace(/[\\/:*?"<>|\x00-\x1f]/g,'-').slice(0,140) || 'document';
export async function saveExport(blob:Blob,name:string):Promise<string> {
  if(isDesktopRuntime()) return invoke<string>('save_export_file',{fileName:safeFilename(name),bytes:Array.from(new Uint8Array(await blob.arrayBuffer()))});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=safeFilename(name);a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);return name;
}
export async function openExportFolder() {
  if(isDesktopRuntime())await invoke('open_export_folder');
}
