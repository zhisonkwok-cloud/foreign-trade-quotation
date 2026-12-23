import type { Customer, Quote } from '../types';

const customerSnapshotMatches = (quote: Quote) =>
  Boolean(quote.customerId && quote.customerSnapshot?.id === quote.customerId);

export const resolveQuoteCustomer = (
  quote: Quote | undefined,
  customers: Customer[],
  fallback: Customer,
): Customer => {
  if (!quote) return fallback;
  if (customerSnapshotMatches(quote)) return quote.customerSnapshot as Customer;
  return customers.find((customer) => customer.id === quote.customerId)
    ?? quote.customerSnapshot
    ?? fallback;
};

export const synchronizeQuoteCustomer = (
  quote: Quote,
  customers: Customer[],
  fallback: Customer,
): Quote => {
  if (customerSnapshotMatches(quote)) return quote;

  const customer = customers.find((entry) => entry.id === quote.customerId)
    ?? quote.customerSnapshot
    ?? fallback;
  return {
    ...quote,
    customerId: customer.id,
    customerSnapshot: { ...customer },
  };
};
