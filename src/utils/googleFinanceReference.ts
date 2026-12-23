import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { isDesktopRuntime } from './desktopRuntime';

export const GOOGLE_FINANCE_USD_CNY_URL = 'https://www.google.com/finance/quote/USD-CNY';

const REFERENCE_WINDOW_LABEL = 'google-finance-usd-cny';

const openInBrowser = () => {
  window.open(GOOGLE_FINANCE_USD_CNY_URL, '_blank', 'noopener,noreferrer');
};

/**
 * Opens a read-only external reference. It never reads the web page or sends
 * any quotation data, so all rate selection remains a manual user decision.
 */
export const openGoogleFinanceUsdCnyReference = async () => {
  if (!isDesktopRuntime()) {
    openInBrowser();
    return;
  }

  try {
    const existing = await WebviewWindow.getByLabel(REFERENCE_WINDOW_LABEL);
    if (existing) {
      await existing.show();
      await existing.setFocus();
      return;
    }

    const referenceWindow = new WebviewWindow(REFERENCE_WINDOW_LABEL, {
      url: GOOGLE_FINANCE_USD_CNY_URL,
      title: '汇率参考 · USD/CNY · Google Finance',
      width: 1100,
      height: 780,
      minWidth: 880,
      minHeight: 620,
      center: true,
      resizable: true,
    });
    void referenceWindow.once('tauri://error', openInBrowser);
  } catch {
    openInBrowser();
  }
};
