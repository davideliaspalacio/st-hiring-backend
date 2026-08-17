export interface Event {
  id: number;
  name: string;
  date: Date;
  location: string;
  description: string;
  // A count rather than the ticket rows: a list view only needs how many are
  // left, and embedding them made a single page weigh hundreds of kilobytes.
  availableTicketsCount: number;
  createdAt: Date;
  updatedAt: Date;
};
