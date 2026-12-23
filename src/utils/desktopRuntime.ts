import { invoke, isTauri } from '@tauri-apps/api/core';

export const isDesktopRuntime = () => isTauri();

export interface DesktopInstallStatus {
  runningFromDmg: boolean;
}

export const initializeDesktopRuntime = async () => {
  if (!isDesktopRuntime()) return false;
  const result = await invoke<{ ready: boolean }>('initialize_desktop_storage');
  return result.ready;
};

export const getDesktopInstallStatus = async (): Promise<DesktopInstallStatus> => {
  if (!isDesktopRuntime()) return { runningFromDmg: false };
  return invoke<DesktopInstallStatus>('get_desktop_install_status');
};
