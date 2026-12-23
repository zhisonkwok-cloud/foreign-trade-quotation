import { Quote, QuoteLine } from '../types';

export const money = (value: number, currency = 'USD') => {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      minimumFractionDigits: 2,
    }).format(value || 0);
  } catch {
    return `${currency || 'USD'} ${(value || 0).toFixed(2)}`;
  }
};

export const lineAmount = (line: QuoteLine) =>
  roundCurrency(line.quantity * line.unitPrice);

export const subtotal = (quote: Quote) =>
  roundCurrency(quote.lines.reduce((sum, line) => sum + lineAmount(line), 0));

export const total = (quote: Quote) =>
  roundCurrency(subtotal(quote) + quote.freight + quote.discount);

export const roundCurrency = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;
