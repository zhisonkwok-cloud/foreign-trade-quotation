export interface M3TeamTestRuntime {
  enabled: boolean;
  apiBaseUrl: string;
}

const configuredApiBaseUrl = (import.meta.env.VITE_M3_TEST_API_URL ?? '').replace(/\/$/, '');

export const m3TeamTestRuntime: M3TeamTestRuntime = {
  enabled: import.meta.env.VITE_M3_TEST_MODE === '1',
  apiBaseUrl: configuredApiBaseUrl,
};
