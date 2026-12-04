# Email Threads API

This project implements the thread-first Email Threads API for warpSpeed: threads are the
primary object, drafts belong inside the conversation that created them, and every read is
scoped to the authenticated user.

## Features

- `GET /api/threads` — list threads for the authenticated user, newest activity first
- `GET /api/threads?folder=drafts` — the drafts folder (threads that contain at least one draft)
- `GET /api/threads?folder=archived` — archived threads (deleted ones are never returned)
- `GET /api/threads?search=invoice` — search across thread subject and message bodies
- `GET /api/threads?includeDrafts=false` — hide drafts from the returned message list
- `GET /api/threads/:id` — open one thread with its messages in chronological order
- `POST /api/threads/:id/drafts` — create a draft inside a thread and bump the thread's recency
- Swagger/OpenAPI at `/api-docs`

## Identity and access control

Identity comes from the `Authorization: Bearer <jwt>` header only. A caller-supplied
`x-user-id` header is ignored, and the Prisma queries always add `ownerId` from the token, so
one user cannot read, search or draft into another user's threads.

## Drafts and recency

`POST /api/threads/:id/drafts` inserts a message with `isDraft = true` in the existing thread
and updates the thread's `lastActivity`, so the conversation moves to the top of the listing
and stays in the correct conversation. Nothing creates a second thread for a draft.

## Running

1. `npm install`
2. `npx prisma generate`
3. `npx prisma db push`
4. `npm test`
5. `npm run dev` (API on port 3000, docs at `/api-docs`)
