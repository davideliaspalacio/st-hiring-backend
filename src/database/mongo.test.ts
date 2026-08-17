import { MongoClient } from 'mongodb';
import { connectMongo } from './mongo';

const mockConnect = jest.fn();
const mockClose = jest.fn();
const mockDb = jest.fn();

/**
 * connectMongo builds the client itself rather than receiving it, so the driver
 * is the one seam available. Everything below asserts on how the client is
 * constructed and used, never on a running database.
 */
jest.mock('mongodb', () => ({
  MongoClient: jest.fn(() => ({
    connect: mockConnect,
    close: mockClose,
    db: mockDb,
  })),
}));

const MongoClientMock = MongoClient as unknown as jest.Mock;

// Mirrors the constants in mongo.ts, which are private on purpose: the test
// pins the observable contract instead of importing the implementation.
const DEFAULT_URI = 'mongodb://root:example@localhost:27017';
const DATABASE_NAME = 'seetickets';
const SERVER_SELECTION_TIMEOUT_MS = 5000;

describe('connectMongo', () => {
  const originalUri = process.env.MONGO_URI;
  const database = { databaseName: DATABASE_NAME };

  beforeEach(() => {
    delete process.env.MONGO_URI;
    mockConnect.mockResolvedValue(undefined);
    mockClose.mockResolvedValue(undefined);
    mockDb.mockReturnValue(database);
  });

  afterAll(() => {
    if (originalUri === undefined) {
      delete process.env.MONGO_URI;
    } else {
      process.env.MONGO_URI = originalUri;
    }
  });

  describe('connection uri', () => {
    it('uses the uri it is given', async () => {
      await connectMongo('mongodb://explicit:27017');

      expect(MongoClientMock).toHaveBeenCalledWith(
        'mongodb://explicit:27017',
        expect.any(Object),
      );
    });

    it('reads MONGO_URI from the environment when no uri is passed', async () => {
      process.env.MONGO_URI = 'mongodb://from-env:27017';

      await connectMongo();

      expect(MongoClientMock).toHaveBeenCalledWith(
        'mongodb://from-env:27017',
        expect.any(Object),
      );
    });

    it('falls back to the docker compose default so the project runs without a .env', async () => {
      await connectMongo();

      expect(MongoClientMock).toHaveBeenCalledWith(DEFAULT_URI, expect.any(Object));
    });

    it('prefers an explicit uri over the environment', async () => {
      process.env.MONGO_URI = 'mongodb://from-env:27017';

      await connectMongo('mongodb://explicit:27017');

      expect(MongoClientMock).toHaveBeenCalledWith(
        'mongodb://explicit:27017',
        expect.any(Object),
      );
    });
  });

  it('bounds server selection so a missing Mongo fails instead of hanging', async () => {
    await connectMongo();

    expect(MongoClientMock).toHaveBeenCalledWith(expect.any(String), {
      serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
    });
  });

  it('connects before handing the connection back', async () => {
    await connectMongo();

    expect(mockConnect).toHaveBeenCalledTimes(1);
  });

  it('rejects when the driver cannot connect, so startup fails loudly', async () => {
    mockConnect.mockRejectedValue(new Error('connection refused'));

    await expect(connectMongo()).rejects.toThrow('connection refused');
  });

  it('returns the application database', async () => {
    const connection = await connectMongo();

    expect(mockDb).toHaveBeenCalledWith(DATABASE_NAME);
    expect(connection.db).toBe(database);
  });

  it('closes the underlying client', async () => {
    const connection = await connectMongo();

    await connection.close();

    expect(mockClose).toHaveBeenCalledTimes(1);
  });
});
