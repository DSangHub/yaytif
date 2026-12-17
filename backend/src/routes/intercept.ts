import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import {
  ChannelType,
  Prisma,
  UrgencyColor,
  type ConnectedAccount,
  type InterceptedMessage,
  type PrismaClient,
  type UrgencyRule,
} from '@prisma/client';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { badRequest, notFound, unauthorized } from '../lib/errors.js';
import {
  serializeConnectedAccount,
  serializeInterceptedMessage,
  serializeUrgencyRule,
} from '../lib/serializers.js';
import { fetchGmailHistoryMessages } from '../lib/gmailHistory.js';
import { decryptSecret, encryptSecret, TokenEncryptionError } from '../lib/tokenCrypto.js';
import { emptyQuerySchema, parseInput, uuidSchema } from '../lib/validation.js';
import type { RouteContext } from './context.js';

export const EXPIRY_SWEEP_INTERVAL_MS = 60_000;
export const DEFAULT_BLUE_AUTO_DELETE_MINS = 60;
export const DEFAULT_URGENCY_COLOR = UrgencyColor.BLUE;
export const SMS_SNIPPET_MAX_LENGTH = 280;
export const EMPTY_TWIML = '<Response/>';

export const DEFAULT_TIMERS_MINS: Record<UrgencyColor, number | null> = {
  [UrgencyColor.RED]: null,
  [UrgencyColor.AMBER]: 1440,
  [UrgencyColor.GREEN]: 360,
  [UrgencyColor.BLUE]: 60,
};

const MIN_AUTO_DELETE_MINS = 1;
const MAX_AUTO_DELETE_MINS = 30 * 24 * 60;
const MIN_PRIORITY_ORDER = 1;
const MAX_PRIORITY_ORDER = 1_000;

const channelSchema = z.nativeEnum(ChannelType);
const urgencyColorSchema = z.nativeEnum(UrgencyColor);
const isoDateTimeSchema = z.string().datetime({ offset: true });

const ruleIdParamsSchema = z
  .object({
    ruleId: uuidSchema,
  })
  .strict();

const accountIdParamsSchema = z
  .object({
    accountId: uuidSchema,
  })
  .strict();

const listRulesQuerySchema = z
  .object({
    userId: uuidSchema,
  })
  .strict();

const optionalMatchSchema = z.string().trim().min(1).max(200).nullable().optional();

const autoDeleteMinsSchema = z
  .number()
  .int()
  .min(MIN_AUTO_DELETE_MINS)
  .max(MAX_AUTO_DELETE_MINS)
  .nullable();

const createRuleBodySchema = z
  .object({
    userId: uuidSchema,
    matchSender: optionalMatchSchema,
    matchKeyword: optionalMatchSchema,
    color: urgencyColorSchema,
    autoDeleteMins: autoDeleteMinsSchema.optional(),
    priorityOrder: z
      .number()
      .int()
      .min(MIN_PRIORITY_ORDER)
      .max(MAX_PRIORITY_ORDER)
      .optional()
      .default(10),
  })
  .strict()
  .refine(
    (data) =>
      (data.matchSender !== undefined && data.matchSender !== null) ||
      (data.matchKeyword !== undefined && data.matchKeyword !== null),
    { message: 'At least one of matchSender or matchKeyword is required' },
  );

const updateRuleBodySchema = z
  .object({
    matchSender: optionalMatchSchema,
    matchKeyword: optionalMatchSchema,
    color: urgencyColorSchema.optional(),
    autoDeleteMins: autoDeleteMinsSchema.optional(),
    priorityOrder: z.number().int().min(MIN_PRIORITY_ORDER).max(MAX_PRIORITY_ORDER).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

const listAccountsQuerySchema = z
  .object({
    userId: uuidSchema,
  })
  .strict();

const connectAccountBodySchema = z
  .object({
    userId: uuidSchema,
    channel: channelSchema,
    address: z.string().trim().min(3).max(255),
    accessToken: z.string().trim().min(1).max(8_192).optional(),
    refreshToken: z.string().trim().min(1).max(8_192).optional(),
    watchHistoryId: z.string().trim().min(1).max(128).optional(),
    subscriptionId: z.string().trim().min(1).max(128).optional(),
    watchExpiresAt: isoDateTimeSchema.optional(),
  })
  .strict();

const deleteAccountQuerySchema = z
  .object({
    userId: uuidSchema,
  })
  .strict();

const listMessagesQuerySchema = z
  .object({
    userId: uuidSchema,
    channel: channelSchema.optional(),
    cursor: uuidSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).optional().default(100),
  })
  .strict();

const twilioSmsBodySchema = z
  .object({
    MessageSid: z.string().trim().min(1).max(64),
    From: z.string().trim().min(1).max(64),
    To: z.string().trim().min(1).max(64),
    Body: z.string().max(4_000).optional().default(''),
    AccountSid: z.string().trim().min(1).max(64).optional(),
    NumMedia: z.union([z.string(), z.number()]).optional(),
  })
  .strip();

const gmailPubSubBodySchema = z
  .object({
    message: z
      .object({
        data: z.string().trim().min(1),
        messageId: z.string().trim().min(1).max(128).optional(),
        message_id: z.string().trim().min(1).max(128).optional(),
        publishTime: z.string().trim().min(1).max(64).optional(),
        publish_time: z.string().trim().min(1).max(64).optional(),
        attributes: z.record(z.string()).optional(),
      })
      .strip(),
    subscription: z.string().trim().min(1).max(512).optional(),
  })
  .strip();

const gmailPushDataSchema = z
  .object({
    emailAddress: z.string().trim().email().max(255),
    historyId: z.union([z.string(), z.number()]).optional(),
    id: z.string().trim().min(1).max(128).optional(),
    from: z.string().trim().min(1).max(255).optional(),
    subject: z.string().max(500).optional(),
    snippet: z.string().max(4_000).optional(),
    body: z.string().max(8_000).optional(),
  })
  .strip();

const outlookValidationQuerySchema = z
  .object({
    validationToken: z.string().min(1).max(2_048).optional(),
    token: z.string().min(1).max(256).optional(),
  })
  .strict();

const outlookNotificationSchema = z
  .object({
    subscriptionId: z.string().trim().min(1).max(128).optional(),
    clientState: z.string().max(128).optional(),
    changeType: z.string().trim().min(1).max(64).optional(),
    resource: z.string().trim().min(1).max(1_024).optional(),
    resourceData: z
      .object({
        id: z.string().trim().min(1).max(256).optional(),
        '@odata.type': z.string().optional(),
        '@odata.id': z.string().optional(),
      })
      .strip()
      .optional(),
    from: z.string().trim().min(1).max(255).optional(),
    subject: z.string().max(500).optional(),
    body: z.string().max(8_000).optional(),
    snippet: z.string().max(4_000).optional(),
    mailbox: z.string().trim().email().max(255).optional(),
  })
  .strip();

const outlookWebhookBodySchema = z
  .object({
    value: z.array(outlookNotificationSchema).min(1).max(100),
  })
  .strip();

export interface SweepExpiredMessagesResult {
  deletedCount: number;
}

export interface ExpirySweeperHandle {
  stop: () => void;
}

export interface StartExpirySweeperOptions {
  prisma: PrismaClient;
  now: () => Date;
  intervalMs?: number;
  log?: {
    error: (error: unknown, message: string) => void;
    info?: (payload: Record<string, unknown>, message: string) => void;
  };
}

function secretsEqual(expected: string, provided: string): boolean {
  const expectedDigest = createHash('sha256').update(expected).digest();
  const providedDigest = createHash('sha256').update(provided).digest();
  return timingSafeEqual(expectedDigest, providedDigest);
}

function headerString(value: unknown): string | undefined {
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  if (Array.isArray(value) && typeof value[0] === 'string' && value[0].length > 0) {
    return value[0];
  }
  return undefined;
}

export function normalizePhoneNumber(value: string): string {
  const trimmed = value.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  return hasPlus ? `+${digits}` : digits;
}

export function normalizeAccountAddress(channel: ChannelType, value: string): string {
  if (channel === ChannelType.SMS_TWILIO) {
    return normalizePhoneNumber(value);
  }
  return value.trim().toLowerCase();
}

export function defaultAutoDeleteMins(color: UrgencyColor): number | null {
  return DEFAULT_TIMERS_MINS[color];
}

function decodeBase64Utf8(value: string): string {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64').toString('utf8');
}

function parseGmailPushData(encoded: string): z.infer<typeof gmailPushDataSchema> {
  let decoded: unknown;
  try {
    decoded = JSON.parse(decodeBase64Utf8(encoded));
  } catch {
    throw badRequest('Gmail Pub/Sub message.data must be base64-encoded JSON', 'INVALID_GMAIL_PUSH');
  }
  return parseInput(gmailPushDataSchema, decoded);
}

function extractEmailFromResource(resource: string | undefined): string | undefined {
  if (resource === undefined) {
    return undefined;
  }
  const match = resource.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return match?.[0]?.toLowerCase();
}

function lastResourceSegment(resource: string | undefined): string | undefined {
  if (resource === undefined) {
    return undefined;
  }
  const parts = resource.split('/').filter((part) => part.length > 0);
  const last = parts[parts.length - 1];
  if (last === undefined || last.includes("'")) {
    const quoted = last?.match(/'([^']+)'/);
    return quoted?.[1];
  }
  return last;
}

export function computeTwilioSignature(
  authToken: string,
  url: string,
  params: Record<string, string>,
): string {
  const sortedKeys = Object.keys(params).sort();
  let data = url;
  for (const key of sortedKeys) {
    data += `${key}${params[key] ?? ''}`;
  }
  return createHmac('sha1', authToken).update(data, 'utf8').digest('base64');
}

function flattenTwilioParams(body: unknown): Record<string, string> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return {};
  }
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
    if (typeof value === 'string' || typeof value === 'number') {
      params[key] = String(value);
    }
  }
  return params;
}

function verifyTwilioSignature(request: FastifyRequest, authToken: string): boolean {
  const provided = headerString(request.headers['x-twilio-signature']);
  if (provided === undefined) {
    return false;
  }
  const host = headerString(request.headers['x-forwarded-host']) ?? request.hostname;
  const proto = headerString(request.headers['x-forwarded-proto']) ?? request.protocol;
  const url = `${proto}://${host}${request.url}`;
  const expected = computeTwilioSignature(authToken, url, flattenTwilioParams(request.body));
  const expectedDigest = createHash('sha256').update(expected).digest();
  const providedDigest = createHash('sha256').update(provided).digest();
  return timingSafeEqual(expectedDigest, providedDigest);
}

function verifyGmailPushToken(
  request: FastifyRequest,
  expectedToken: string,
  queryToken: string | undefined,
): boolean {
  const headerToken =
    headerString(request.headers['x-goog-channel-token']) ??
    headerString(request.headers['x-pubsub-token']);
  const provided = queryToken ?? headerToken;
  if (provided === undefined) {
    return false;
  }
  return secretsEqual(expectedToken, provided);
}

function encryptOptionalToken(
  plaintext: string | undefined,
  encryptionKey: string | undefined,
): string | null | undefined {
  if (plaintext === undefined) {
    return undefined;
  }
  if (encryptionKey === undefined) {
    throw badRequest(
      'TOKEN_ENCRYPTION_KEY is required to store OAuth tokens',
      'TOKEN_ENCRYPTION_KEY_REQUIRED',
    );
  }
  try {
    return encryptSecret(plaintext, encryptionKey);
  } catch (error) {
    if (error instanceof TokenEncryptionError) {
      throw badRequest(error.message, 'TOKEN_ENCRYPTION_KEY_INVALID');
    }
    throw error;
  }
}

export function ruleMatchesMessage(
  rule: Pick<UrgencyRule, 'matchSender' | 'matchKeyword'>,
  message: { sender: string; text: string },
): boolean {
  const senderNeedle = rule.matchSender?.trim().toLowerCase() ?? '';
  const keywordNeedle = rule.matchKeyword?.trim().toLowerCase() ?? '';
  const senderHit =
    senderNeedle.length > 0 && message.sender.toLowerCase().includes(senderNeedle);
  const keywordHit =
    keywordNeedle.length > 0 && message.text.toLowerCase().includes(keywordNeedle);
  return senderHit || keywordHit;
}

export interface ClassifiedMessage {
  color: UrgencyColor;
  expiresAt: Date | null;
  matchedRuleId: string | null;
}

export async function classifyMessage(
  prisma: PrismaClient,
  userId: string,
  sender: string,
  text: string,
  now: Date,
): Promise<ClassifiedMessage> {
  const rules = await prisma.urgencyRule.findMany({
    where: { userId },
    orderBy: [{ priorityOrder: 'asc' }],
  });
  const matched = rules.find((rule) => ruleMatchesMessage(rule, { sender, text }));
  if (matched === undefined) {
    return {
      color: DEFAULT_URGENCY_COLOR,
      expiresAt: computeExpiresAt(now, DEFAULT_TIMERS_MINS[UrgencyColor.BLUE]),
      matchedRuleId: null,
    };
  }

  const mins = matched.autoDeleteMins ?? DEFAULT_TIMERS_MINS[matched.color];
  return {
    color: matched.color,
    expiresAt: computeExpiresAt(now, mins),
    matchedRuleId: matched.id,
  };
}

async function requireUser(prisma: PrismaClient, userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });
  if (!user) {
    throw notFound('User not found', 'USER_NOT_FOUND');
  }
}

interface PersistInterceptedMessageInput {
  account: ConnectedAccount;
  externalId: string;
  sender: string;
  subject: string | null;
  snippet: string;
  receivedAt: Date;
}

interface PersistInterceptedMessageResult {
  message: InterceptedMessage;
  idempotent: boolean;
}

function computeExpiresAt(receivedAt: Date, autoDeleteMins: number | null): Date | null {
  if (!autoDeleteMins) {
    return null;
  }
  return new Date(receivedAt.getTime() + autoDeleteMins * 60_000);
}

async function persistInterceptedMessage(
  prisma: PrismaClient,
  input: PersistInterceptedMessageInput,
): Promise<PersistInterceptedMessageResult> {
  const classifiedText = `${input.subject ?? ''} ${input.snippet}`.trim();
  return prisma.$transaction(async (tx) => {
    const existing = await tx.interceptedMessage.findUnique({
      where: {
        channel_externalId: {
          channel: input.account.channel,
          externalId: input.externalId,
        },
      },
    });
    const classified = await classifyMessage(
      tx as unknown as PrismaClient,
      input.account.userId,
      input.sender,
      classifiedText.length > 0 ? classifiedText : input.snippet,
      input.receivedAt,
    );

    try {
      const message = await tx.interceptedMessage.upsert({
        where: {
          channel_externalId: {
            channel: input.account.channel,
            externalId: input.externalId,
          },
        },
        create: {
          userId: input.account.userId,
          channel: input.account.channel,
          externalId: input.externalId,
          sender: input.sender,
          subject: input.subject,
          snippet: input.snippet,
          color: classified.color,
          receivedAt: input.receivedAt,
          expiresAt: classified.expiresAt,
        },
        update: {
          sender: input.sender,
          subject: input.subject,
          snippet: input.snippet,
        },
      });
      return { message, idempotent: existing !== null };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const raced = await tx.interceptedMessage.findUnique({
          where: {
            channel_externalId: {
              channel: input.account.channel,
              externalId: input.externalId,
            },
          },
        });
        if (raced) {
          return { message: raced, idempotent: true };
        }
      }
      throw error;
    }
  });
}

async function findConnectedAccount(
  prisma: PrismaClient,
  channel: ChannelType,
  address: string,
): Promise<ConnectedAccount | null> {
  return prisma.connectedAccount.findUnique({
    where: {
      channel_address: {
        channel,
        address,
      },
    },
  });
}

function sendOutlookValidation(reply: FastifyReply, validationToken: string) {
  return reply.code(200).type('text/plain; charset=utf-8').send(validationToken);
}

export async function sweepExpiredMessages(
  prisma: PrismaClient,
  now: Date,
): Promise<SweepExpiredMessagesResult> {
  const result = await prisma.interceptedMessage.deleteMany({
    where: {
      expiresAt: { lte: now },
    },
  });
  return { deletedCount: result.count };
}

export function startExpirySweeper(options: StartExpirySweeperOptions): ExpirySweeperHandle {
  const intervalMs = options.intervalMs ?? EXPIRY_SWEEP_INTERVAL_MS;
  let stopped = false;
  let inFlight = false;

  const runSweep = (): void => {
    if (stopped || inFlight) {
      return;
    }
    inFlight = true;
    void sweepExpiredMessages(options.prisma, options.now())
      .then((result) => {
        options.log?.info?.(
          { deletedCount: result.deletedCount, intervalMs },
          'Expired intercepted messages swept',
        );
      })
      .catch((error: unknown) => {
        options.log?.error(error, 'Expiry sweeper failed');
      })
      .finally(() => {
        inFlight = false;
      });
  };

  const timer = setInterval(runSweep, intervalMs);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  return {
    stop: () => {
      stopped = true;
      clearInterval(timer);
    },
  };
}

function registerFormUrlEncodedParser(app: FastifyInstance): void {
  if (app.hasContentTypeParser('application/x-www-form-urlencoded')) {
    return;
  }
  app.addContentTypeParser(
    'application/x-www-form-urlencoded',
    { parseAs: 'string' },
    (_request, body, done) => {
      try {
        const raw = typeof body === 'string' ? body : String(body);
        const params = new URLSearchParams(raw);
        const parsed: Record<string, string> = {};
        for (const [key, value] of params.entries()) {
          parsed[key] = value;
        }
        done(null, parsed);
      } catch (error) {
        done(error as Error, undefined);
      }
    },
  );
}

export function registerInterceptRoutes(app: FastifyInstance, ctx: RouteContext): void {
  registerFormUrlEncodedParser(app);

  app.post('/accounts', async (request, reply) => {
    parseInput(emptyQuerySchema, request.query);
    const body = parseInput(connectAccountBodySchema, request.body);

    if (
      body.channel === ChannelType.EMAIL_OUTLOOK &&
      ctx.env.OUTLOOK_WEBHOOK_CLIENT_STATE === undefined
    ) {
      throw badRequest(
        'Outlook accounts require OUTLOOK_WEBHOOK_CLIENT_STATE',
        'OUTLOOK_CLIENT_STATE_REQUIRED',
      );
    }

    if (
      body.channel !== ChannelType.SMS_TWILIO &&
      (body.accessToken !== undefined || body.refreshToken !== undefined) &&
      ctx.env.TOKEN_ENCRYPTION_KEY === undefined
    ) {
      throw badRequest(
        'TOKEN_ENCRYPTION_KEY is required to store OAuth tokens',
        'TOKEN_ENCRYPTION_KEY_REQUIRED',
      );
    }

    const address = normalizeAccountAddress(body.channel, body.address);
    const accessTokenEnc = encryptOptionalToken(body.accessToken, ctx.env.TOKEN_ENCRYPTION_KEY);
    const refreshTokenEnc = encryptOptionalToken(body.refreshToken, ctx.env.TOKEN_ENCRYPTION_KEY);
    const watchExpiresAt =
      body.watchExpiresAt !== undefined ? new Date(body.watchExpiresAt) : undefined;

    const account = await ctx.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: body.userId },
        select: { id: true },
      });
      if (!user) {
        throw notFound('User not found', 'USER_NOT_FOUND');
      }

      return tx.connectedAccount.upsert({
        where: {
          channel_address: {
            channel: body.channel,
            address,
          },
        },
        create: {
          userId: body.userId,
          channel: body.channel,
          address,
          accessTokenEnc: accessTokenEnc ?? null,
          refreshTokenEnc: refreshTokenEnc ?? null,
          watchHistoryId: body.watchHistoryId ?? null,
          subscriptionId: body.subscriptionId ?? null,
          watchExpiresAt: watchExpiresAt ?? null,
        },
        update: {
          userId: body.userId,
          ...(accessTokenEnc !== undefined ? { accessTokenEnc } : {}),
          ...(refreshTokenEnc !== undefined ? { refreshTokenEnc } : {}),
          ...(body.watchHistoryId !== undefined ? { watchHistoryId: body.watchHistoryId } : {}),
          ...(body.subscriptionId !== undefined ? { subscriptionId: body.subscriptionId } : {}),
          ...(watchExpiresAt !== undefined ? { watchExpiresAt } : {}),
        },
      });
    });

    return reply.code(200).send(serializeConnectedAccount(account));
  });

  app.get('/accounts', async (request, reply) => {
    const query = parseInput(listAccountsQuerySchema, request.query);
    await requireUser(ctx.prisma, query.userId);

    const accounts = await ctx.prisma.connectedAccount.findMany({
      where: { userId: query.userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    return reply.code(200).send({
      userId: query.userId,
      accounts: accounts.map(serializeConnectedAccount),
      count: accounts.length,
    });
  });

  app.delete('/accounts/:accountId', async (request, reply) => {
    const params = parseInput(accountIdParamsSchema, request.params);
    const query = parseInput(deleteAccountQuerySchema, request.query);

    const result = await ctx.prisma.$transaction(async (tx) => {
      const existing = await tx.connectedAccount.findUnique({
        where: { id: params.accountId },
      });
      if (!existing || existing.userId !== query.userId) {
        throw notFound('Connected account not found', 'CONNECTED_ACCOUNT_NOT_FOUND');
      }
      await tx.interceptedMessage.deleteMany({
        where: { userId: existing.userId, channel: existing.channel },
      });
      await tx.connectedAccount.delete({
        where: { id: existing.id },
      });
      return existing;
    });

    return reply.code(200).send({
      id: result.id,
      deleted: true,
    });
  });

  app.post('/rules', async (request, reply) => {
    parseInput(emptyQuerySchema, request.query);
    const body = parseInput(createRuleBodySchema, request.body);
    await requireUser(ctx.prisma, body.userId);

    const rule = await ctx.prisma.urgencyRule.create({
      data: {
        userId: body.userId,
        matchSender: body.matchSender ?? null,
        matchKeyword: body.matchKeyword ?? null,
        color: body.color,
        autoDeleteMins: body.autoDeleteMins === undefined ? null : body.autoDeleteMins,
        priorityOrder: body.priorityOrder,
      },
    });

    return reply.code(201).send(serializeUrgencyRule(rule));
  });

  app.get('/rules', async (request, reply) => {
    const query = parseInput(listRulesQuerySchema, request.query);
    await requireUser(ctx.prisma, query.userId);

    const rules = await ctx.prisma.urgencyRule.findMany({
      where: { userId: query.userId },
      orderBy: [{ priorityOrder: 'asc' }, { id: 'asc' }],
    });

    return reply.code(200).send({
      userId: query.userId,
      rules: rules.map(serializeUrgencyRule),
      count: rules.length,
    });
  });

  app.get('/rules/:ruleId', async (request, reply) => {
    const params = parseInput(ruleIdParamsSchema, request.params);
    parseInput(emptyQuerySchema, request.query);

    const rule = await ctx.prisma.urgencyRule.findUnique({
      where: { id: params.ruleId },
    });
    if (!rule) {
      throw notFound('Urgency rule not found', 'URGENCY_RULE_NOT_FOUND');
    }

    return reply.code(200).send(serializeUrgencyRule(rule));
  });

  app.patch('/rules/:ruleId', async (request, reply) => {
    const params = parseInput(ruleIdParamsSchema, request.params);
    parseInput(emptyQuerySchema, request.query);
    const body = parseInput(updateRuleBodySchema, request.body);

    const existing = await ctx.prisma.urgencyRule.findUnique({
      where: { id: params.ruleId },
    });
    if (!existing) {
      throw notFound('Urgency rule not found', 'URGENCY_RULE_NOT_FOUND');
    }

    const nextMatchSender =
      body.matchSender !== undefined ? body.matchSender : existing.matchSender;
    const nextMatchKeyword =
      body.matchKeyword !== undefined ? body.matchKeyword : existing.matchKeyword;
    if (
      (nextMatchSender === null || nextMatchSender.length === 0) &&
      (nextMatchKeyword === null || nextMatchKeyword.length === 0)
    ) {
      throw badRequest(
        'At least one of matchSender or matchKeyword is required',
        'VALIDATION_ERROR',
      );
    }

    const data: Prisma.UrgencyRuleUpdateInput = {};
    if (body.matchSender !== undefined) {
      data.matchSender = body.matchSender;
    }
    if (body.matchKeyword !== undefined) {
      data.matchKeyword = body.matchKeyword;
    }
    if (body.color !== undefined) {
      data.color = body.color;
    }
    if (body.autoDeleteMins !== undefined) {
      data.autoDeleteMins = body.autoDeleteMins;
    }
    if (body.priorityOrder !== undefined) {
      data.priorityOrder = body.priorityOrder;
    }

    const updated = await ctx.prisma.urgencyRule.update({
      where: { id: existing.id },
      data,
    });

    return reply.code(200).send(serializeUrgencyRule(updated));
  });

  app.delete('/rules/:ruleId', async (request, reply) => {
    const params = parseInput(ruleIdParamsSchema, request.params);
    parseInput(emptyQuerySchema, request.query);

    const existing = await ctx.prisma.urgencyRule.findUnique({
      where: { id: params.ruleId },
    });
    if (!existing) {
      throw notFound('Urgency rule not found', 'URGENCY_RULE_NOT_FOUND');
    }

    await ctx.prisma.urgencyRule.delete({
      where: { id: existing.id },
    });

    return reply.code(200).send({
      id: existing.id,
      deleted: true,
    });
  });

  app.get('/messages', async (request, reply) => {
    const query = parseInput(listMessagesQuerySchema, request.query);
    await requireUser(ctx.prisma, query.userId);

    const now = ctx.now();
    const rows = await ctx.prisma.interceptedMessage.findMany({
      where: {
        userId: query.userId,
        ...(query.channel !== undefined ? { channel: query.channel } : {}),
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      ...(query.cursor !== undefined ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > query.limit;
    const messages = hasMore ? rows.slice(0, query.limit) : rows;
    const lastMessage = messages[messages.length - 1];
    const nextCursor = hasMore && lastMessage !== undefined ? lastMessage.id : null;

    return reply.code(200).send({
      messages: messages.map(serializeInterceptedMessage),
      userId: query.userId,
      count: messages.length,
      nextCursor,
    });
  });

  app.post('/webhooks/sms/twilio', async (request, reply) => {
    parseInput(emptyQuerySchema, request.query);
    if (ctx.env.TWILIO_AUTH_TOKEN !== undefined) {
      if (!verifyTwilioSignature(request, ctx.env.TWILIO_AUTH_TOKEN)) {
        throw unauthorized('Invalid or missing Twilio signature', 'INVALID_TWILIO_SIGNATURE');
      }
    }

    const body = parseInput(twilioSmsBodySchema, request.body);
    const to = normalizePhoneNumber(body.To);
    const account = await findConnectedAccount(ctx.prisma, ChannelType.SMS_TWILIO, to);
    if (!account) {
      return reply.code(200).type('text/xml; charset=utf-8').send(EMPTY_TWIML);
    }

    await persistInterceptedMessage(ctx.prisma, {
      account,
      externalId: body.MessageSid,
      sender: normalizePhoneNumber(body.From),
      subject: null,
      snippet: body.Body.slice(0, SMS_SNIPPET_MAX_LENGTH),
      receivedAt: ctx.now(),
    });

    return reply.code(200).type('text/xml; charset=utf-8').send(EMPTY_TWIML);
  });

  app.post('/webhooks/email/gmail', async (request, reply) => {
    const query = parseInput(
      z
        .object({
          token: z.string().min(1).max(256).optional(),
        })
        .strict(),
      request.query,
    );
    if (ctx.env.GMAIL_PUBSUB_TOKEN !== undefined) {
      if (!verifyGmailPushToken(request, ctx.env.GMAIL_PUBSUB_TOKEN, query.token)) {
        throw unauthorized('Invalid or missing Gmail Pub/Sub token', 'INVALID_GMAIL_PUBSUB_TOKEN');
      }
    }

    const rawBody =
      typeof request.body === 'object' && request.body !== null
        ? (request.body as { message?: { data?: unknown } })
        : undefined;
    const rawData = rawBody?.message?.data;
    if (typeof rawData !== 'string' || rawData.trim().length === 0) {
      return reply.code(204).send();
    }

    const body = parseInput(gmailPubSubBodySchema, request.body);
    const pushData = parseGmailPushData(body.message.data);
    const mailbox = pushData.emailAddress.trim().toLowerCase();
    const account = await findConnectedAccount(ctx.prisma, ChannelType.EMAIL_GMAIL, mailbox);
    if (!account) {
      return reply.code(204).send();
    }

    const previousHistoryId = account.watchHistoryId;
    if (pushData.historyId !== undefined) {
      await ctx.prisma.connectedAccount.update({
        where: { id: account.id },
        data: { watchHistoryId: String(pushData.historyId) },
      });
    }

    const encryptionKey = ctx.env.TOKEN_ENCRYPTION_KEY;
    const accessTokenEnc = account.accessTokenEnc;
    const historyStart = previousHistoryId ?? (pushData.historyId !== undefined ? String(pushData.historyId) : null);
    if (encryptionKey !== undefined && accessTokenEnc !== null && historyStart !== null) {
      void (async () => {
        try {
          const accessToken = decryptSecret(accessTokenEnc, encryptionKey);
          const messages = await fetchGmailHistoryMessages({
            accessToken,
            startHistoryId: historyStart,
          });
          for (const message of messages) {
            await persistInterceptedMessage(ctx.prisma, {
              account,
              externalId: message.externalId,
              sender: message.sender,
              subject: message.subject,
              snippet: message.snippet.slice(0, SMS_SNIPPET_MAX_LENGTH),
              receivedAt: ctx.now(),
            });
          }
        } catch (error: unknown) {
          request.log.error(error, 'Gmail history fetch failed');
        }
      })();
    }

    return reply.code(200).send({ queued: true });
  });

  const handleOutlookWebhook = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseInput(outlookValidationQuerySchema, request.query);
    if (query.validationToken !== undefined) {
      return sendOutlookValidation(reply, query.validationToken);
    }

    if (request.method === 'GET') {
      throw badRequest(
        'Outlook validationToken is required for subscription handshake',
        'VALIDATION_TOKEN_REQUIRED',
      );
    }

    const body = parseInput(outlookWebhookBodySchema, request.body);
    const acceptedIds: string[] = [];

    for (const notification of body.value) {
      const mailbox =
        notification.mailbox ?? extractEmailFromResource(notification.resource) ?? undefined;
      const account =
        mailbox !== undefined
          ? await findConnectedAccount(ctx.prisma, ChannelType.EMAIL_OUTLOOK, mailbox)
          : notification.subscriptionId !== undefined
            ? await ctx.prisma.connectedAccount.findFirst({
                where: {
                  channel: ChannelType.EMAIL_OUTLOOK,
                  subscriptionId: notification.subscriptionId,
                },
              })
            : null;

      if (!account) {
        throw unauthorized(
          'Outlook notification does not match a connected mailbox',
          'INVALID_CLIENT_STATE',
        );
      }

      const expectedState = ctx.env.OUTLOOK_WEBHOOK_CLIENT_STATE;
      if (expectedState === undefined || notification.clientState === undefined) {
        throw unauthorized('Outlook notification clientState is required', 'INVALID_CLIENT_STATE');
      }
      if (!secretsEqual(expectedState, notification.clientState)) {
        throw unauthorized('Outlook notification clientState mismatch', 'INVALID_CLIENT_STATE');
      }

      if (notification.subscriptionId !== undefined) {
        await ctx.prisma.connectedAccount.update({
          where: { id: account.id },
          data: { subscriptionId: notification.subscriptionId },
        });
      }

      const externalId =
        notification.resourceData?.id ??
        lastResourceSegment(notification.resource) ??
        notification.subscriptionId ??
        account.address;
      const sender = notification.from?.trim() ?? account.address;
      const subject = notification.subject?.trim() || 'Outlook mailbox update';
      const snippet =
        notification.snippet?.trim() ||
        notification.body?.trim() ||
        notification.resource ||
        'Outlook mailbox update';

      const persisted = await persistInterceptedMessage(ctx.prisma, {
        account,
        externalId,
        sender,
        subject,
        snippet,
        receivedAt: ctx.now(),
      });
      acceptedIds.push(persisted.message.id);
    }

    return reply.code(202).send({
      status: 'accepted',
      count: acceptedIds.length,
      messageIds: acceptedIds,
    });
  };

  app.get('/webhooks/email/outlook', handleOutlookWebhook);
  app.post('/webhooks/email/outlook', handleOutlookWebhook);
}
