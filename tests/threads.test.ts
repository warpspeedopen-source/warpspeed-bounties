import express from 'express';
import request from 'supertest';

import { ThreadsController } from '../src/controllers/threadsController';
import { threadsService } from '../src/services/threadsService';

jest.mock('@prisma/client', () => {
  const thread = {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  };
  const message = { create: jest.fn() };
  return {
    PrismaClient: jest.fn(() => ({ thread, message })),
    __mock: { thread, message },
  };
});

const prismaMock = (jest.requireMock('@prisma/client') as any).__mock;
const thread = prismaMock.thread;
const message = prismaMock.message;

const BASE = { authorization: 'Bearer user123' };

const serviceArgs: Record<string, any>[] = [];

const controller = new ThreadsController({
  listThreads: async (userId: string, options: Record<string, any>) => {
    serviceArgs.push({ userId, ...options });
    return {
      data: [],
      pagination: {
        limit: options.limit ?? 50,
        offset: options.offset ?? 0,
        totalItems: 0,
        hasMore: false,
      },
    };
  },
  getThread: jest.fn(async (userId: string, id: string) => ({ id, ownerId: userId })),
  createDraft: threadsService.createDraft,
} as any);

const app = express();
app.use(express.json());
app.get('/api/threads', (req, res) => controller.listThreads(req as any, res as any));
app.get('/api/threads/:id', (req, res) => controller.getThread(req as any, res as any));
app.post('/api/threads/:id/drafts', (req, res) => controller.createDraft(req as any, res as any));

function lastServiceArgs(): Record<string, any> {
  return serviceArgs[serviceArgs.length - 1] ?? {};
}

describe('Threads API identity', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    serviceArgs.length = 0;
  });

  it('rejects requests without a bearer token', async () => {
    const res = await request(app).get('/api/threads');
    expect(res.status).toBe(401);
  });

  it('does not trust a caller-controlled x-user-id header', async () => {
    await request(app)
      .get('/api/threads')
      .set('x-user-id', 'attacker')
      .set('authorization', 'Bearer user123');

    expect(lastServiceArgs().userId).toBe('user123');
  });

  it('treats a malformed token as unauthenticated', async () => {
    const res = await request(app).get('/api/threads').set('authorization', 'user123');
    expect(res.status).toBe(401);
  });
});

describe('GET /api/threads', () => {
  it('filters to the authenticated user by default', async () => {
    await request(app).get('/api/threads').set(BASE);

    expect(lastServiceArgs()).toEqual(
      expect.objectContaining({ userId: 'user123', folder: undefined, limit: 50, offset: 0, includeDrafts: true }),
    );
  });

  it('filters to draft threads for the drafts folder', async () => {
    await request(app).get('/api/threads?folder=drafts').set(BASE);

    expect(lastServiceArgs().folder).toBe('drafts');
  });

  it('excludes archived threads for the inbox folder', async () => {
    await request(app).get('/api/threads?folder=inbox').set(BASE);

    expect(lastServiceArgs().folder).toBe('inbox');
  });

  it('passes the search term through for subject/body matching', async () => {
    await request(app).get('/api/threads?search=invoice').set(BASE);

    expect(lastServiceArgs().search).toBe('invoice');
  });

  it('clamps the limit and applies pagination', async () => {
    await request(app).get('/api/threads?limit=1000&offset=25').set(BASE);

    expect(lastServiceArgs().limit).toBe(100);
    expect(lastServiceArgs().offset).toBe(25);
  });

  it('can hide drafts from the thread payload', async () => {
    await request(app).get('/api/threads?includeDrafts=false').set(BASE);

    expect(lastServiceArgs().includeDrafts).toBe(false);
  });
});

describe('GET /api/threads/:id', () => {
  it('returns 404 when the thread does not belong to the caller', async () => {
    (controller.service.getThread as any).mockRejectedValueOnce(new Error('Thread not found'));

    const res = await request(app).get('/api/threads/other-user-thread').set(BASE);
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Thread not found');
  });

  it('rejects empty draft bodies with a validation error', async () => {
    const bad = await request(app).post('/api/threads/t1/drafts').set(BASE).send({});
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe('VALIDATION_ERROR');
    expect(thread.update).not.toHaveBeenCalled();
  });
});

describe('POST /api/threads/:id/drafts', () => {
  beforeEach(() => {
    thread.findFirst.mockResolvedValue({ id: 't1', lastActivity: new Date('2020-01-01') });
    message.create.mockResolvedValue({ id: 'draft1', threadId: 't1', body: 'hi', isDraft: true });
    thread.update.mockResolvedValue({ id: 't1', lastActivity: new Date('2020-01-02') });
    thread.findFirst.mockClear();
    thread.update.mockClear();
    message.create.mockClear();
  });

  it('creates a draft in the owned thread and refreshes recency', async () => {
    const res = await request(app)
      .post('/api/threads/t1/drafts')
      .set(BASE)
      .send({ body: 'draft body' });

    expect(res.status).toBe(201);
    expect(res.body.message).toMatchObject({ id: 'draft1', isDraft: true, threadId: 't1' });
    expect(thread.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 't1' }, data: { lastActivity: expect.any(Date) } }),
    );
  });

  it('keeps the draft in the conversation instead of creating a new thread', async () => {
    await request(app).post('/api/threads/t1/drafts').set(BASE).send({ body: 'draft body' });

    expect(message.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ threadId: 't1', isDraft: true, senderId: 'user123' }),
      }),
    );
  });

  it('returns 404 for a thread that does not belong to the caller', async () => {
    thread.findFirst.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/threads/t1/drafts')
      .set(BASE)
      .send({ body: 'x' });

    expect(res.status).toBe(404);
    expect(message.create).not.toHaveBeenCalled();
  });

  it('ignores a caller-supplied owner on the body', async () => {
    await request(app).post('/api/threads/t1/drafts').set(BASE).send({ body: 'x', ownerId: 'someone-else' });

    expect(message.create.mock.calls[0][0].data.ownerId).toBeUndefined();
  });
});
