import type { QuoteLanguage, QuoteLine } from '../types';

export const quoteLineDescription = (line: QuoteLine, language: QuoteLanguage) => {
  if (language === 'en') return line.description;
  return line.localizedDescriptions?.[language] || line.description;
};

export const quoteLineDescriptionPatch = (description: string): Partial<QuoteLine> => ({
  description,
  // 手工修改客户版主描述后，产品库中的旧翻译不再可靠。
  localizedDescriptions: undefined,
});
