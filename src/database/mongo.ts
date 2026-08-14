import { Db, MongoClient } from 'mongodb';

// Mirrors the fallbacks in knexfile.ts: the defaults match docker-compose.yml,
// so the project runs out of the box even without a .env file.
const DEFAULT_MONGO_URI = 'mongodb://root:example@localhost:27017';

// Same database name as the PostgreSQL one — it is the same application, only
// a different store. The URI carries credentials but no database.
const DATABASE_NAME = 'seetickets';

// Fail fast instead of hanging on the driver's 30s default: a missing Mongo
// should surface as a startup error, not as a request that never returns.
const SERVER_SELECTION_TIMEOUT_MS = 5000;

export interface MongoConnection {
  db: Db;
  close(): Promise<void>;
}

export const connectMongo = async (
  uri: string = process.env.MONGO_URI ?? DEFAULT_MONGO_URI,
): Promise<MongoConnection> => {
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
  });

  await client.connect();

  return {
    db: client.db(DATABASE_NAME),
    close: () => client.close(),
  };
};
