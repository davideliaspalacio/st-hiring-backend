import { Knex } from 'knex';
import { Ticket } from '../entity/ticket';

export interface TicketsDAL {
  getTicketsByEvent(eventId: number): Promise<Ticket[]>;
  countAvailableByEvents(eventIds: number[]): Promise<Map<number, number>>;
}

export const createTicketDAL = (knex: Knex): TicketsDAL => {
  return {
    async getTicketsByEvent(eventId): Promise<Ticket[]> {
      return await knex<Ticket>('tickets').select('*').where('event_id', eventId);
    },

    /**
     * Counts available tickets for many events in a single round trip, keyed by
     * event id. Replaces one query per event, and keeps whole ticket rows from
     * being shipped to a caller that only needs a number.
     */
    async countAvailableByEvents(eventIds): Promise<Map<number, number>> {
      if (eventIds.length === 0) {
        return new Map();
      }

      const rows = await knex('tickets')
        .select('event_id')
        .count<{ event_id: number; count: string }[]>('id as count')
        .whereIn('event_id', eventIds)
        .andWhere('status', 'available')
        .groupBy('event_id');

      // Events with zero available tickets are absent from a GROUP BY result,
      // so callers must default to 0 rather than assume every id is present.
      return new Map(rows.map((row) => [Number(row.event_id), Number(row.count)]));
    },
  };
}
