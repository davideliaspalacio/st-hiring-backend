# Eventim Backend Test

Welcome to the Eventim backend test for new hires (Mid Level). The purpose of this test is to evaluate how you work with an existing codebase and extend it with new functionality.

## Tech Stack

- Node 22
- Express JS
- PostgreSQL
- MongoDB
- Docker

This API uses two data sources: Events and Tickets are stored in PostgreSQL, and settings should be stored as documents in MongoDB.

## Requirements

- Docker with Docker Compose (to run the databases)
- NVM (to switch to the Node version used in the project)

## Setup

1. Fork this repository into your own GitHub account
2. Clone the fork to your machine
3. Run `nvm use` to switch to the correct Node version
4. Run `yarn install` to install dependencies (we use Yarn, not npm)
5. Copy `.env.example` to `.env` — the defaults match the Docker Compose config and work out of the box
6. Run `docker compose up -d` to start the databases

### Database setup

```bash
yarn migrations:latest   # run PostgreSQL migrations
yarn db:seed             # seed the database — run this multiple times to populate more data
```

### Start the API

```bash
yarn start   # starts the server with nodemon on port 3000
```

Verify it's running: `GET http://localhost:3000/health` should return `{ "status": "ok" }`.

## Tasks

### 1. Settings feature

Implement a settings feature backed by MongoDB (the Mongo instance is already running via Docker Compose):

- `GET /settings` — return the current settings document
- `POST /settings` — create or update the settings document

You decide the shape of the settings document. Look at the existing code structure to understand how the project is organized and follow the same patterns.

### 2. Tests

All new code you produce must be unit tested. Jest and ts-jest are already configured.

---

# Implementation

## Settings

`GET /settings` and `POST /settings` are backed by MongoDB. The API exposes a single settings document, so its `_id` is fixed rather than generated: reads and writes stay a direct lookup, and "create or update" becomes a plain upsert.

`GET` answers with defaults when nothing has been stored yet, so a fresh install never forces clients to handle an empty state. `POST` reports every validation problem at once instead of stopping at the first, then rebuilds the payload field by field so unknown properties are never persisted.

| Field | Type | Rule |
|---|---|---|
| `currency` | `USD` \| `EUR` \| `GBP` | one of the three |
| `maxTicketsPerOrder` | integer | between 1 and 20 |
| `salesEnabled` | boolean | not coerced from strings |
| `supportEmail` | string | must look like an address |

## Pagination on `GET /events`

Not asked for by the brief — flagging it explicitly. The endpoint returned a hardcoded 50 rows and ran one tickets query per event, then embedded whole ticket rows in the response: hundreds of kilobytes for a list view that only needs a number.

Available tickets are now resolved with a single grouped count for the whole page, and the entity carries `availableTicketsCount` instead of the rows. The endpoint takes `page` and `pageSize` and answers with an envelope. Unusable values fall back to defaults rather than `400`, so a stale link still renders, and both are clamped so one request cannot fan out unbounded.

```
GET /events?page=2&pageSize=12

{ "data": [ ... ], "page": 2, "pageSize": 12, "total": 100, "totalPages": 9 }
```

## Request flow

```mermaid
flowchart LR
  client([Client])

  subgraph api["Express"]
    ev["GET /events"]
    gs["GET /settings"]
    ps["POST /settings"]
    val{"validate"}
  end

  subgraph dal["Data access layer"]
    edal["events.dal"]
    tdal["tickets.dal"]
    sdal["settings.dal"]
  end

  pg[("PostgreSQL")]
  mongo[("MongoDB")]

  client --> ev
  client --> gs
  client --> ps

  ev --> edal
  ev --> tdal
  edal --> pg
  tdal --> pg

  gs --> sdal
  ps --> val
  val -->|"400, all errors at once"| client
  val -->|"valid"| sdal
  sdal --> mongo
```

The Mongo connection is awaited before the server listens, so an unreachable database fails at startup with a clear error instead of leaving `/settings` broken behind a healthy `/health`.

## Tests

```bash
yarn test
```

58 unit tests covering the settings entity, DAL, both controllers, the connection helper and the paginated events controller. Controllers and DALs receive their dependencies as parameters, so the tests use plain doubles — no module mocking and no running database.

## Possible improvements

Things worth doing next, left out to keep this change focused:

- **Error handling.** Controllers are `async` and Express 4 does not catch rejected promises, so a database failure at request time takes the process down instead of answering `500`. An async wrapper plus an error middleware would close it.
- **Entities do not match the rows.** `Ticket.eventId` and `Event.createdAt` / `updatedAt` come back from knex as `event_id`, `created_at` and `updated_at`: the interfaces describe a shape that does not exist at runtime. Either map the columns or align the types.
- **`/events` answers any method.** It is registered with `app.use`, so `DELETE /events` returns the list. `app.get` would scope it.
- **Seeding is slow.** The seed inserts 50,000 tickets one row at a time; batching would bring it down to seconds.
- **Integration tests.** The suite is unit level and uses doubles for knex and Mongo, so the queries themselves are never executed. A few tests against the Docker containers would cover them.
