import { Request, Response } from 'express';
import { EventDAL } from '../dal/events.dal';
import { TicketsDAL } from '../dal/tickets.dal';
import { Event } from '../entity/event';
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE,
  MAX_PAGE_SIZE,
  createGetEventsController,
} from './get-events';

const buildEvent = (id: number): Event => ({ id, name: `Event ${id}` } as Event);

const createEventsDALDouble = (overrides: Partial<EventDAL> = {}): EventDAL => ({
  getEvents: jest.fn().mockResolvedValue([]),
  countEvents: jest.fn().mockResolvedValue(0),
  ...overrides,
});

const createTicketsDALDouble = (
  counts: Map<number, number> = new Map(),
): TicketsDAL => ({
  getTicketsByEvent: jest.fn().mockResolvedValue([]),
  countAvailableByEvents: jest.fn().mockResolvedValue(counts),
});

const createResponseDouble = () => {
  const res = { json: jest.fn().mockReturnThis() };
  return res as unknown as Response & typeof res;
};

const run = async (
  query: Request['query'],
  eventsDAL: EventDAL,
  ticketsDAL: TicketsDAL,
) => {
  const res = createResponseDouble();
  await createGetEventsController({ eventsDAL, ticketsDAL })({ query } as Request, res);
  return (res.json as jest.Mock).mock.calls[0][0];
};

describe('GET /events controller', () => {
  describe('pagination', () => {
    it('defaults to the first page when no query params are given', async () => {
      const eventsDAL = createEventsDALDouble({
        countEvents: jest.fn().mockResolvedValue(100),
      });

      const body = await run({}, eventsDAL, createTicketsDALDouble());

      expect(body).toMatchObject({ page: 1, pageSize: DEFAULT_PAGE_SIZE, total: 100 });
      expect(eventsDAL.getEvents).toHaveBeenCalledWith(DEFAULT_PAGE_SIZE, 0);
    });

    it('translates the requested page into an offset', async () => {
      const eventsDAL = createEventsDALDouble();

      await run({ page: '3', pageSize: '10' }, eventsDAL, createTicketsDALDouble());

      expect(eventsDAL.getEvents).toHaveBeenCalledWith(10, 20);
    });

    it('caps the page size so one request cannot fan out unbounded', async () => {
      const eventsDAL = createEventsDALDouble();

      const body = await run({ pageSize: '5000' }, eventsDAL, createTicketsDALDouble());

      expect(body.pageSize).toBe(MAX_PAGE_SIZE);
      expect(eventsDAL.getEvents).toHaveBeenCalledWith(MAX_PAGE_SIZE, 0);
    });

    it('caps the page so the offset cannot overflow the database integer type', async () => {
      const eventsDAL = createEventsDALDouble();

      const body = await run(
        { page: '10000000000000000000' },
        eventsDAL,
        createTicketsDALDouble(),
      );

      expect(body.page).toBe(MAX_PAGE);
      expect(eventsDAL.getEvents).toHaveBeenCalledWith(
        DEFAULT_PAGE_SIZE,
        (MAX_PAGE - 1) * DEFAULT_PAGE_SIZE,
      );
    });

    it.each([['0'], ['-4'], ['abc'], ['1.5'], [undefined]])(
      'falls back to page 1 for the unusable value %p',
      async (page) => {
        const body = await run({ page }, createEventsDALDouble(), createTicketsDALDouble());

        expect(body.page).toBe(1);
      },
    );

    it('reports the total number of pages', async () => {
      const eventsDAL = createEventsDALDouble({
        countEvents: jest.fn().mockResolvedValue(25),
      });

      const body = await run({ pageSize: '10' }, eventsDAL, createTicketsDALDouble());

      expect(body.totalPages).toBe(3);
    });

    it('reports one page when there are no events at all', async () => {
      const body = await run({}, createEventsDALDouble(), createTicketsDALDouble());

      expect(body.totalPages).toBe(1);
    });
  });

  describe('available ticket counts', () => {
    it('attaches the count for each event and never the ticket rows', async () => {
      const eventsDAL = createEventsDALDouble({
        getEvents: jest.fn().mockResolvedValue([buildEvent(1), buildEvent(2)]),
        countEvents: jest.fn().mockResolvedValue(2),
      });
      const ticketsDAL = createTicketsDALDouble(new Map([[1, 163], [2, 4]]));

      const body = await run({}, eventsDAL, ticketsDAL);

      expect(body.data[0]).toMatchObject({ id: 1, availableTicketsCount: 163 });
      expect(body.data[1]).toMatchObject({ id: 2, availableTicketsCount: 4 });
      expect(body.data[0]).not.toHaveProperty('availableTickets');
    });

    it('reports zero for an event missing from the grouped count', async () => {
      const eventsDAL = createEventsDALDouble({
        getEvents: jest.fn().mockResolvedValue([buildEvent(7)]),
        countEvents: jest.fn().mockResolvedValue(1),
      });

      const body = await run({}, eventsDAL, createTicketsDALDouble(new Map()));

      expect(body.data[0].availableTicketsCount).toBe(0);
    });

    it('asks for the counts of the whole page in a single call', async () => {
      const eventsDAL = createEventsDALDouble({
        getEvents: jest.fn().mockResolvedValue([buildEvent(1), buildEvent(2), buildEvent(3)]),
        countEvents: jest.fn().mockResolvedValue(3),
      });
      const ticketsDAL = createTicketsDALDouble();

      await run({}, eventsDAL, ticketsDAL);

      expect(ticketsDAL.countAvailableByEvents).toHaveBeenCalledTimes(1);
      expect(ticketsDAL.countAvailableByEvents).toHaveBeenCalledWith([1, 2, 3]);
      expect(ticketsDAL.getTicketsByEvent).not.toHaveBeenCalled();
    });
  });
});
