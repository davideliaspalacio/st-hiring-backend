import { Knex } from 'knex';
import { Event } from '../entity/event';

export interface EventDAL {
  getEvents(limit: number, offset?: number): Promise<Event[]>;
  countEvents(): Promise<number>;
}

export const createEventDAL = (knex: Knex): EventDAL => {
  return {
    async getEvents(limit, offset = 0): Promise<Event[]> {
      // Ordered explicitly: without it Postgres gives no stability guarantee
      // across queries, so the same row could appear on two pages.
      return await knex<Event>('events')
        .select('*')
        .orderBy('id', 'asc')
        .limit(limit)
        .offset(offset);
    },

    async countEvents(): Promise<number> {
      const [row] = await knex('events').count<{ count: string }[]>('id as count');
      return Number(row.count);
    },
  };
}
