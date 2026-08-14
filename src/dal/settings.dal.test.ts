import { Db } from 'mongodb';
import { createSettingsDAL } from './settings.dal';
import { DEFAULT_SETTINGS, Settings } from '../entity/settings';

const SETTINGS_ID = 'app-settings';

const storedSettings: Settings = {
  currency: 'EUR',
  maxTicketsPerOrder: 4,
  salesEnabled: false,
  supportEmail: 'help@eventim.com',
};

/**
 * Minimal stand-in for the Mongo collection: the DAL only ever calls findOne
 * and findOneAndUpdate, so nothing else needs to exist. Injecting the Db keeps
 * these tests free of a running database.
 */
const createDbDouble = (collection: {
  findOne?: jest.Mock;
  findOneAndUpdate?: jest.Mock;
}) => ({ collection: jest.fn().mockReturnValue(collection) } as unknown as Db);

describe('settings DAL', () => {
  describe('getSettings', () => {
    it('returns the defaults when no document has been stored yet', async () => {
      const findOne = jest.fn().mockResolvedValue(null);
      const dal = createSettingsDAL(createDbDouble({ findOne }));

      await expect(dal.getSettings()).resolves.toEqual(DEFAULT_SETTINGS);
    });

    it('looks the document up by its fixed id', async () => {
      const findOne = jest.fn().mockResolvedValue(null);
      const dal = createSettingsDAL(createDbDouble({ findOne }));

      await dal.getSettings();

      expect(findOne).toHaveBeenCalledWith({ _id: SETTINGS_ID });
    });

    it('returns the stored settings when the document exists', async () => {
      const findOne = jest
        .fn()
        .mockResolvedValue({ _id: SETTINGS_ID, ...storedSettings });
      const dal = createSettingsDAL(createDbDouble({ findOne }));

      await expect(dal.getSettings()).resolves.toEqual(storedSettings);
    });

    it('does not leak the mongo _id to callers', async () => {
      const findOne = jest
        .fn()
        .mockResolvedValue({ _id: SETTINGS_ID, ...storedSettings });
      const dal = createSettingsDAL(createDbDouble({ findOne }));

      const settings = await dal.getSettings();

      expect(settings).not.toHaveProperty('_id');
    });
  });

  describe('upsertSettings', () => {
    it('upserts against the fixed id and returns the updated document', async () => {
      const findOneAndUpdate = jest
        .fn()
        .mockResolvedValue({ _id: SETTINGS_ID, ...storedSettings });
      const dal = createSettingsDAL(createDbDouble({ findOneAndUpdate }));

      await expect(dal.upsertSettings(storedSettings)).resolves.toEqual(
        storedSettings,
      );

      expect(findOneAndUpdate).toHaveBeenCalledWith(
        { _id: SETTINGS_ID },
        { $set: storedSettings },
        { upsert: true, returnDocument: 'after' },
      );
    });

    it('returns what the database stored rather than what was requested', async () => {
      const persisted: Settings = { ...storedSettings, maxTicketsPerOrder: 7 };
      const findOneAndUpdate = jest
        .fn()
        .mockResolvedValue({ _id: SETTINGS_ID, ...persisted });
      const dal = createSettingsDAL(createDbDouble({ findOneAndUpdate }));

      await expect(dal.upsertSettings(storedSettings)).resolves.toEqual(
        persisted,
      );
    });

    it('falls back to the requested settings when no document comes back', async () => {
      const findOneAndUpdate = jest.fn().mockResolvedValue(null);
      const dal = createSettingsDAL(createDbDouble({ findOneAndUpdate }));

      await expect(dal.upsertSettings(storedSettings)).resolves.toEqual(
        storedSettings,
      );
    });

    it('does not leak the mongo _id to callers', async () => {
      const findOneAndUpdate = jest
        .fn()
        .mockResolvedValue({ _id: SETTINGS_ID, ...storedSettings });
      const dal = createSettingsDAL(createDbDouble({ findOneAndUpdate }));

      const settings = await dal.upsertSettings(storedSettings);

      expect(settings).not.toHaveProperty('_id');
    });
  });
});
