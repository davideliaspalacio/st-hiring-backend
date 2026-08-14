import { Request, Response } from 'express';
import { SettingsDAL } from '../dal/settings.dal';
import {
  CURRENCIES,
  Currency,
  MAX_TICKETS_PER_ORDER,
  MIN_TICKETS_PER_ORDER,
  Settings,
} from '../entity/settings';

// Deliberately permissive: rejecting addresses is the mail server's job, not
// this API's. It only catches obviously malformed input.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Returns a list of human readable problems with the payload, empty when the
 * body is a valid Settings object.
 */
export const validateSettings = (body: unknown): string[] => {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return ['body must be an object'];
  }

  const { currency, maxTicketsPerOrder, salesEnabled, supportEmail } =
    body as Record<keyof Settings, unknown>;

  const errors: string[] = [];

  if (!CURRENCIES.includes(currency as Currency)) {
    errors.push(`currency must be one of: ${CURRENCIES.join(', ')}`);
  }

  if (
    typeof maxTicketsPerOrder !== 'number' ||
    !Number.isInteger(maxTicketsPerOrder) ||
    maxTicketsPerOrder < MIN_TICKETS_PER_ORDER ||
    maxTicketsPerOrder > MAX_TICKETS_PER_ORDER
  ) {
    errors.push(
      `maxTicketsPerOrder must be an integer between ${MIN_TICKETS_PER_ORDER} and ${MAX_TICKETS_PER_ORDER}`,
    );
  }

  if (typeof salesEnabled !== 'boolean') {
    errors.push('salesEnabled must be a boolean');
  }

  if (typeof supportEmail !== 'string' || !EMAIL_PATTERN.test(supportEmail)) {
    errors.push('supportEmail must be a valid email address');
  }

  return errors;
};

/**
 * Rebuilds the payload field by field, so unknown properties sent by a client
 * are dropped instead of being persisted. Only call on a validated body.
 */
export const toSettings = (body: unknown): Settings => {
  const { currency, maxTicketsPerOrder, salesEnabled, supportEmail } =
    body as Record<keyof Settings, unknown>;

  return {
    currency: currency as Currency,
    maxTicketsPerOrder: maxTicketsPerOrder as number,
    salesEnabled: salesEnabled as boolean,
    supportEmail: supportEmail as string,
  };
};

export const createPostSettingsController = ({
  settingsDAL,
}: {
  settingsDAL: SettingsDAL;
}) => async (req: Request, res: Response) => {
  const errors = validateSettings(req.body);

  if (errors.length > 0) {
    res.status(400).json({ error: errors.join('; ') });
    return;
  }

  const settings = await settingsDAL.upsertSettings(toSettings(req.body));
  res.json(settings);
};
