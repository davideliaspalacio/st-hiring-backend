import { EventDAL } from "../dal/events.dal";
import { Request, Response } from "express";
import { TicketsDAL } from "../dal/tickets.dal";

export const DEFAULT_PAGE_SIZE = 12;

export const MAX_PAGE_SIZE = 50;

// Bounds the OFFSET so a hand-crafted page number cannot overflow Postgres'
// bigint and take the process down with an unhandled driver rejection.
export const MAX_PAGE = 100_000;

/**
 * Reads a positive integer query param, falling back when it is missing or not
 * a usable number. Out-of-range values are clamped rather than rejected, so a
 * stale link never 400s on a read-only endpoint.
 */
const readPositiveInt = (value: unknown, fallback: number, max: number) => {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 1) {
    return fallback;
  }

  return Math.min(parsed, max);
};

export const createGetEventsController = ({
  eventsDAL,
  ticketsDAL,
}: {
  eventsDAL: EventDAL;
  ticketsDAL: TicketsDAL
}) => async (req: Request, res: Response) => {
  const page = readPositiveInt(req.query.page, 1, MAX_PAGE);
  const pageSize = readPositiveInt(req.query.pageSize, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);

  const total = await eventsDAL.countEvents();
  const events = await eventsDAL.getEvents(pageSize, (page - 1) * pageSize);

  // One grouped count for the whole page, instead of a query per event.
  const counts = await ticketsDAL.countAvailableByEvents(events.map((event) => event.id));

  const data = events.map((event) => ({
    ...event,
    availableTicketsCount: counts.get(event.id) ?? 0,
  }));

  res.json({
    data,
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  });
};
