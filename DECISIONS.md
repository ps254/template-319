# Decisions

Why this project is built the way it is, in the owner's own words. Each
`<!-- OWNER: ... -->` block is for you to replace with your answer.


## Money type

Chosen: `NUMERIC(18, 2)` in PostgreSQL, Prisma `Decimal`, GraphQL `String` amounts (`prisma/schema.prisma`, `src/wallet/money.ts`).

<!-- OWNER: which type you store and return amounts as, and why; what the
README output would look like with the other option -->


## Primary keys and seed data

Chosen: `SERIAL` ids; migration `20261221120000_wallet_numeric_indexes` runs `setval` to `MAX(id)` after the seed inserts.

<!-- OWNER: what happens on the first insert after the seed, and how you
handled it -->


## Balance and available

Chosen: `balance` sums `COMPLETED` credits minus `COMPLETED` debits; `available` subtracts outstanding outgoing `HELD` rows that have no child (`src/wallet/wallet.service.ts`).

<!-- OWNER: which transactions count towards balance and towards available
(statuses, holds, parent_id), with an example from the data -->


## Monthly stats

Chosen: UTC calendar months, per currency, `COMPLETED` external flows only; own-account transfers excluded (`src/wallet/wallet.service.ts`).

<!-- OWNER: how months are cut (time zone), what counts as income and
expense (own-account transfers, refunds, chargebacks), and what you do about
accounts in different currencies -->


## Mutations and concurrency

Chosen: each mutation runs in a DB transaction and locks involved accounts with `SELECT ... FOR UPDATE` in id order (`src/wallet/wallet.service.ts`).

<!-- OWNER: what stops two concurrent withdrawals or transfers from
overdrawing an account when the app runs in two replicas -->


## Nested data in GraphQL

Chosen: `@ResolveField` for `accounts`, `transactions`, and `monthlyStats`; balances loaded with one SQL aggregate per user; transactions fetched only when requested (`src/wallet/user.resolver.ts`, `src/wallet/account.resolver.ts`).

<!-- OWNER: how user -> accounts -> transactions / monthlyStats are loaded,
and what queries hit the database for the README query (without
transactions) -->


## Database initialization

Chosen: one-shot Compose `migrate` service runs `prisma migrate deploy`; app replicas start after it succeeds (`docker-compose.yml`).

<!-- OWNER: how and where migrations run, what happens when two replicas
start at the same time, and how you would make them run exactly once -->


## Dockerfile

Chosen: multi-stage `node:24-alpine` image with production `npm ci`, compiled `dist/`, Prisma schema, and non-root runtime; image size about 539 MiB (`Dockerfile`).

<!-- OWNER: what ends up in the final image and why; its size and start
time -->


## Template conventions

Chosen: kept NestJS + Prisma + GraphQL, Jest specs under `tests/`, and `DECISIONS.md` owner blocks; changed money type, replica-safe locking, GraphQL field loading, Docker migrations, and HTTP port `3000`.

<!-- OWNER: which conventions from .claude/skills you kept, changed or
removed, and why -->


## What I delegated

Chosen: application code, Docker setup, tests, and README query capture were produced with a coding agent and checked with `npm run lint`, `npm test`, and live GraphQL against two replicas.

<!-- OWNER: what you wrote or decided yourself, what you delegated to a
tool, and how you checked the result -->
