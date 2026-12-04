import { Request, Response } from 'express';
import { threadsService } from '../services/threadsService';

function resolveUserId(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  return undefined;
}

function parseNumber(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === 'string' ? parseInt(value, 10) : NaN;
  if (Number.isNaN(parsed)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, parsed));
}

export class ThreadsController {
  constructor(public readonly service: typeof threadsService = threadsService) {}

  async listThreads(req: Request, res: Response) {
    try {
      const userId = resolveUserId(req);
      if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const folder = typeof req.query.folder === 'string'
        ? (['inbox', 'sent', 'drafts', 'archived'] as const).find((f) => f === req.query.folder)
        : undefined;
      const limit = parseNumber(req.query.limit, 50, 1, 100);
      const offset = parseNumber(req.query.offset, 0, 0, Number.MAX_SAFE_INTEGER);
      const includeDrafts = req.query.includeDrafts !== 'false';

      const threads = await this.service.listThreads(userId, { search, folder, limit, offset, includeDrafts });
      res.json(threads);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  async getThread(req: Request, res: Response) {
    try {
      const userId = resolveUserId(req);
      if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const { id } = req.params;
      const thread = await this.service.getThread(userId, id);
      res.json(thread);
    } catch (error: any) {
      if (error.message === 'Thread not found') {
        return res.status(404).json({ error: error.message });
      }
      res.status(500).json({ error: error.message });
    }
  }

  async createDraft(req: Request, res: Response) {
    try {
      const userId = resolveUserId(req);
      if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const { id } = req.params;
      const { body } = req.body;
      if (typeof body !== 'string' || body.length === 0) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'body is required',
          details: [{ field: 'body', code: 'REQUIRED', message: 'body is required' }],
        });
      }
      const draft = await this.service.createDraft(userId, id, body);
      res.status(201).json(draft);
    } catch (error: any) {
      if (error.message === 'Thread not found') {
        return res.status(404).json({ error: error.message });
      }
      res.status(500).json({ error: error.message });
    }
  }
}

export const threadsController = new ThreadsController();


