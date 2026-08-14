export type Currency = 'USD' | 'EUR' | 'GBP';

export const CURRENCIES: readonly Currency[] = ['USD', 'EUR', 'GBP'];

export const MIN_TICKETS_PER_ORDER = 1;
export const MAX_TICKETS_PER_ORDER = 20;

export interface Settings {
  currency: Currency;
  maxTicketsPerOrder: number;
  salesEnabled: boolean;
  supportEmail: string;
};

/**
 * Returned by GET /settings when no document has been stored yet, so the API
 * always answers with a usable object instead of forcing clients to handle an
 * empty state on a fresh install.
 */
export const DEFAULT_SETTINGS: Settings = {
  currency: 'USD',
  maxTicketsPerOrder: 10,
  salesEnabled: true,
  supportEmail: 'support@seetickets.com',
};
