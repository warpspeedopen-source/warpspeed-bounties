import { PrismaClient, Prisma } from '@prisma/client';

const prisma = new PrismaClient();

export class ThreadsService {
  /**
   * Lists threads for a user, filtered to the mailbox folder.
   *
   * - `inbox` / `sent`: non-draft threads, excluding archived/deleted.
   * - `drafts`: threads that contain at least one draft (still excluding archived/deleted).
   * - `archived`: threads flagged archived but not deleted.
   * - `undefined`: every non-deleted thread.
   *
   * Recency always comes from the thread's `lastActivity` so draft activity is
   * visible to the mailbox listing without exposing drafts as inbox mail.
   */
  async listThreads(
    userId: string,
    options: {
      search?: string;
      folder?: 'inbox' | 'sent' | 'drafts' | 'archived';
      limit?: number;
      offset?: number;
      includeDrafts?: boolean;
    } = {},
  ) {
    const {
      search,
      folder,
      limit = 50,
      offset = 0,
      includeDrafts = true,
    } = options;

    const where: Prisma.ThreadWhereInput = {
      ownerId: userId,
      isDeleted: false,
      ...(folder === 'archived' ? { isArchived: true } : {}),
      ...(folder === 'inbox' || folder === 'sent' ? { isArchived: false } : {}),
      ...(folder === 'drafts' ? { messages: { some: { isDraft: true } } } : {}),
      ...(search
        ? {
            OR: [
              { subject: { contains: search } },
              { messages: { some: { body: { contains: search } } } },
            ],
          }
        : {}),
    };

    const totalItems = await prisma.thread.count({ where });
    const threads = await prisma.thread.findMany({
      where,
      orderBy: { lastActivity: 'desc' },
      skip: offset,
      take: limit,
      include: {
        messages: {
          where: { isArchived: false, isDeleted: false, ...(includeDrafts ? {} : { isDraft: false }) },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    return {
      data: threads.map((thread) => {
        const messages = thread.messages;
        return {
          ...thread,
          messageCount: messages.filter((m) => !m.isDraft).length,
          draftCount: messages.filter((m) => m.isDraft).length,
          latestMessage: messages[0] ?? null,
        };
      }),
      pagination: {
        limit,
        offset,
        totalItems,
        hasMore: offset + limit < totalItems,
      },
    };
  }

  async getThread(userId: string, threadId: string) {
    const thread = await prisma.thread.findFirst({
      where: { id: threadId, ownerId: userId, isDeleted: false },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!thread) {
      throw new Error('Thread not found');
    }
    return thread;
  }

  /**
   * Stores a draft in the owning thread and refreshes the thread's recency so
   * draft creation is visible in the mailbox ordering.
   */
  async createDraft(userId: string, threadId: string, body: string) {
    const thread = await prisma.thread.findFirst({
      where: { id: threadId, ownerId: userId, isDeleted: false },
      select: { id: true, lastActivity: true },
    });

    if (!thread) {
      throw new Error('Thread not found');
    }

    const message = await prisma.message.create({
      data: {
        threadId,
        senderId: userId,
        body,
        isDraft: true,
      },
    });

    const updatedThread = await prisma.thread.update({
      where: { id: threadId },
      data: { lastActivity: new Date() },
      select: { id: true, lastActivity: true },
    });

    return { message, thread: updatedThread };
  }

  /** Alias kept for callers that phrase the operation as creating a thread draft. */
  async createThreadFromDraft(userId: string, threadId: string, body: string) {
    return this.createDraft(userId, threadId, body);
  }

  /** Drafts-only listing used by the drafts folder and by clients that need the raw rows. */
  async listDrafts(userId: string, limit = 50, offset = 0) {
    return this.listThreads(userId, { folder: 'drafts', limit, offset });
  }
}

export const threadsService = new ThreadsService();

