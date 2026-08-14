import { Request, Response } from 'express';
import { SettingsDAL } from '../dal/settings.dal';
import { DEFAULT_SETTINGS, Settings } from '../entity/settings';
import { createGetSettingsController } from './get-settings';
import {
  createPostSettingsController,
  toSettings,
  validateSettings,
} from './post-settings';

const validSettings: Settings = {
  currency: 'EUR',
  maxTicketsPerOrder: 6,
  salesEnabled: false,
  supportEmail: 'help@eventim.com',
};

/**
 * The controllers receive their DAL as a parameter, so a plain object matching
 * the interface is enough — no module mocking, no database.
 */
const createSettingsDALDouble = (
  overrides: Partial<SettingsDAL> = {},
): SettingsDAL => ({
  getSettings: jest.fn().mockResolvedValue(DEFAULT_SETTINGS),
  upsertSettings: jest.fn().mockImplementation(async (s: Settings) => s),
  ...overrides,
});

const createResponseDouble = () => {
  const res = {
    json: jest.fn().mockReturnThis(),
    status: jest.fn().mockReturnThis(),
  };
  return res as unknown as Response & typeof res;
};

describe('validateSettings', () => {
  it('accepts a well formed payload', () => {
    expect(validateSettings(validSettings)).toEqual([]);
  });

  it.each([null, undefined, 'a string', 42, [1, 2, 3]])(
    'rejects %p as not an object',
    (body) => {
      expect(validateSettings(body)).toEqual(['body must be an object']);
    },
  );

  it('reports every problem at once instead of stopping at the first', () => {
    expect(validateSettings({})).toHaveLength(4);
  });

  it('rejects a currency outside the supported list', () => {
    const errors = validateSettings({ ...validSettings, currency: 'COP' });

    expect(errors).toEqual([expect.stringContaining('currency')]);
  });

  it.each([0, 21, 2.5, '6', null])(
    'rejects %p as maxTicketsPerOrder',
    (maxTicketsPerOrder) => {
      const errors = validateSettings({ ...validSettings, maxTicketsPerOrder });

      expect(errors).toEqual([expect.stringContaining('maxTicketsPerOrder')]);
    },
  );

  it.each([1, 20])('accepts %p at the boundary of the allowed range', (max) => {
    expect(validateSettings({ ...validSettings, maxTicketsPerOrder: max })).toEqual(
      [],
    );
  });

  it('does not coerce strings into booleans', () => {
    const errors = validateSettings({ ...validSettings, salesEnabled: 'false' });

    expect(errors).toEqual([expect.stringContaining('salesEnabled')]);
  });

  it.each(['not-an-email', 'missing@domain', '@nolocal.com', ''])(
    'rejects %p as supportEmail',
    (supportEmail) => {
      const errors = validateSettings({ ...validSettings, supportEmail });

      expect(errors).toEqual([expect.stringContaining('supportEmail')]);
    },
  );
});

describe('toSettings', () => {
  it('drops properties that are not part of the contract', () => {
    const result = toSettings({ ...validSettings, isAdmin: true, _id: 'x' });

    expect(result).toEqual(validSettings);
  });
});

describe('GET /settings controller', () => {
  it('responds with whatever the DAL returns', async () => {
    const settingsDAL = createSettingsDALDouble({
      getSettings: jest.fn().mockResolvedValue(validSettings),
    });
    const res = createResponseDouble();

    await createGetSettingsController({ settingsDAL })({} as Request, res);

    expect(res.json).toHaveBeenCalledWith(validSettings);
  });

  it('responds with the defaults on a fresh install', async () => {
    const settingsDAL = createSettingsDALDouble();
    const res = createResponseDouble();

    await createGetSettingsController({ settingsDAL })({} as Request, res);

    expect(res.json).toHaveBeenCalledWith(DEFAULT_SETTINGS);
  });
});

describe('POST /settings controller', () => {
  it('persists a valid payload and responds with the stored settings', async () => {
    const settingsDAL = createSettingsDALDouble();
    const res = createResponseDouble();

    await createPostSettingsController({ settingsDAL })(
      { body: validSettings } as Request,
      res,
    );

    expect(settingsDAL.upsertSettings).toHaveBeenCalledWith(validSettings);
    expect(res.json).toHaveBeenCalledWith(validSettings);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('strips unknown properties before persisting', async () => {
    const settingsDAL = createSettingsDALDouble();
    const res = createResponseDouble();

    await createPostSettingsController({ settingsDAL })(
      { body: { ...validSettings, isAdmin: true } } as Request,
      res,
    );

    expect(settingsDAL.upsertSettings).toHaveBeenCalledWith(validSettings);
  });

  it('responds 400 and does not touch the database on an invalid payload', async () => {
    const settingsDAL = createSettingsDALDouble();
    const res = createResponseDouble();

    await createPostSettingsController({ settingsDAL })(
      { body: { ...validSettings, currency: 'COP' } } as Request,
      res,
    );

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: expect.stringContaining('currency'),
    });
    expect(settingsDAL.upsertSettings).not.toHaveBeenCalled();
  });

  it('reports every validation problem in a single response', async () => {
    const settingsDAL = createSettingsDALDouble();
    const res = createResponseDouble();

    await createPostSettingsController({ settingsDAL })(
      { body: {} } as Request,
      res,
    );

    const [[{ error }]] = (res.json as jest.Mock).mock.calls;

    expect(error.split('; ')).toHaveLength(4);
  });
});
