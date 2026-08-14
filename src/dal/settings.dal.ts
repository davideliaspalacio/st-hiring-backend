import { Db } from 'mongodb';
import { DEFAULT_SETTINGS, Settings } from '../entity/settings';

const COLLECTION_NAME = 'settings';

// The API exposes a single settings document, so its id is fixed rather than
// generated. This keeps reads and writes to a direct lookup and makes the
// "create or update" requirement a plain upsert.
const SETTINGS_ID = 'app-settings';

interface SettingsDocument extends Settings {
  _id: string;
}

export interface SettingsDAL {
  getSettings(): Promise<Settings>;
  upsertSettings(settings: Settings): Promise<Settings>;
}

// Drops the Mongo _id so storage details never reach the HTTP layer.
const toSettings = ({
  currency,
  maxTicketsPerOrder,
  salesEnabled,
  supportEmail,
}: SettingsDocument): Settings => ({
  currency,
  maxTicketsPerOrder,
  salesEnabled,
  supportEmail,
});

export const createSettingsDAL = (db: Db): SettingsDAL => {
  const collection = db.collection<SettingsDocument>(COLLECTION_NAME);

  return {
    async getSettings(): Promise<Settings> {
      const document = await collection.findOne({ _id: SETTINGS_ID });

      // A fresh install has no collection at all; Mongo returns null rather
      // than failing, so defaults are the natural answer.
      return document ? toSettings(document) : DEFAULT_SETTINGS;
    },

    async upsertSettings(settings): Promise<Settings> {
      const document = await collection.findOneAndUpdate(
        { _id: SETTINGS_ID },
        { $set: settings },
        { upsert: true, returnDocument: 'after' },
      );

      // Returning what was actually stored, not what was requested, so callers
      // never diverge from the database.
      return document ? toSettings(document) : settings;
    },
  };
};
