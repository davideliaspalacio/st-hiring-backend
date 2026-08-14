import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { knex } from 'knex';
import dbConfig from './knexfile';
import { connectMongo } from './database/mongo';
import { createEventDAL } from './dal/events.dal';
import { createTicketDAL } from './dal/tickets.dal';
import { createSettingsDAL } from './dal/settings.dal';
import { createGetEventsController } from './controllers/get-events';
import { createGetSettingsController } from './controllers/get-settings';
import { createPostSettingsController } from './controllers/post-settings';

const start = async () => {
  const Knex = knex(dbConfig.development);

  const eventDAL = createEventDAL(Knex);
  const TicketDAL = createTicketDAL(Knex);

  // Awaited before listening so a missing Mongo surfaces as a startup failure
  // rather than a healthy /health hiding a broken /settings.
  const { db } = await connectMongo();
  const settingsDAL = createSettingsDAL(db);

  const app = express();

  app.use(cors());
  app.use(express.json());

  app.use('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/events', createGetEventsController({ eventsDAL: eventDAL, ticketsDAL: TicketDAL }));

  // app.get/app.post instead of app.use: both share a path but must not answer
  // each other's method. Registered before the catch-all below, which would
  // otherwise swallow them.
  app.get('/settings', createGetSettingsController({ settingsDAL }));
  app.post('/settings', createPostSettingsController({ settingsDAL }));

  app.use('/', (_req, res) => {
    res.json({ message: 'Hello API' });
  });

  app.listen(3000, () => {
    console.log('Server Started');
  });
};

start().catch((error) => {
  console.error('Failed to start server', error);
  process.exit(1);
});
