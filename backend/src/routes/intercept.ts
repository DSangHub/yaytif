import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import {
  ConnectedAccountProvider,
  InterceptedMessageChannel,
  Prisma,
  UrgencyMatchField,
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
import { emptyQuerySchema, parseInput, uuidSchema } from '../lib/validation.js';
import type { RouteContext } from './context.js';

export const EXPIRY_SWEEP_INTERVAL_MS = 60_000;
export const DEFAULT_MESSAGE_TTL_SECONDS = 86_400;
export const DEFAULT_URGENCY_COLOR = '#6B7280';

const MIN_TTL_SECONDS = 60;
const MAX_TTL_SECONDS = 30 * 24 * 60 * 60;
const MIN_PRIORITY = 1;
const MAX_PRIORITY = 1_000;

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'color must be a #RRGGBB hex value');

const matchFieldSchema = z.nativeEnum(UrgencyMatchField);
const channelSchema = z.nativeEnum(InterceptedMessageChannel);
const providerSchema = z.nativeEnum(ConnectedAccountProvider);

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
    active: z
      .enum(['true', 'false'])
      .optional()
      .transform((value) => (value === undefined ? undefined : value === 'true')),
  })
  .strict();

const createRuleBodySchema = z
  .object({
    userId: uuidSchema,
    name: z.string().trim().min(1).max(80),
    matchField: matchFieldSchema,
    matchValue: z.string().trim().min(1).max(200),
    color: hexColorSchema,
    priority: z.number().int().min(MIN_PRIORITY).max(MAX_PRIORITY).optional().default(100),
    ttlSeconds: z
      .number()
      .int()
      .min(MIN_TTL_SECONDS)
      .max(MAX_TTL_SECONDS)
      .optional()
      .default(DEFAULT_MESSAGE_TTL_SECONDS),
    active: z.boolean().optional().default(true),
  })
  .strict();

const updateRuleBodySchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    matchField: matchFieldSchema.optional(),
    matchValue: z.string().trim().min(1).max(200).optional(),
    color: hexColorSchema.optional(),
    priority: z.number().int().min(MIN_PRIORITY).max(MAX_PRIORITY).optional(),
    ttlSeconds: z.number().int().min(MIN_TTL_SECONDS).max(MAX_TTL_SECONDS).optional(),
    active: z.boolean().optional(),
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
    provider: providerSchema,
    externalAccountId: z.string().trim().min(3).max(255),
    webhookClientState: z.string().trim().min(8).max(128).optional(),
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
    limit: z.coerce.number().int().min(1).max(100).optional().default(50),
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

export function normalizeExternalAccountId(
  provider: ConnectedAccountProvider,
  value: string,
): string {
  if (provider === ConnectedAccountProvider.TWILIO_SMS) {
    return normalizePhoneNumber(value);
  }
  return value.trim().toLowerCase();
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

export function ruleMatchesMessage(
  rule: Pick<UrgencyRule, 'matchField' | 'matchValue'>,
  message: { sender: string; subject: string | null; body: string },
): boolean {
  const needle = rule.matchValue.trim().toLowerCase();
  if (needle.length === 0) {
    return false;
  }
  const sender = message.sender.toLowerCase();
  const subject = (message.subject ?? '').toLowerCase();
  const body = message.body.toLowerCase();
  switch (rule.matchField) {
    case UrgencyMatchField.SENDER:
      return sender.includes(needle);
    case UrgencyMatchField.SUBJECT:
      return subject.includes(needle);
    case UrgencyMatchField.BODY:
      return body.includes(needle);
    case UrgencyMatchField.KEYWORD:
      return sender.includes(needle) || subject.includes(needle) || body.includes(needle);
    default: {
      const exhaustive: never = rule.matchField;
      return exhaustive;
    }
  }
}

function selectMatchingRule(
  rules: UrgencyRule[],
  message: { sender: string; subject: string | null; body: string },
): UrgencyRule | undefined {
  return rules.find((rule) => rule.active && ruleMatchesMessage(rule, message));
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
  channel: InterceptedMessageChannel;
  providerMessageId: string;
  sender: string;
  subject: string | null;
  body: string;
  receivedAt: Date;
}

interface PersistInterceptedMessageResult {
  message: InterceptedMessage;
  idempotent: boolean;
}

async function persistInterceptedMessage(
  prisma: PrismaClient,
  input: PersistInterceptedMessageInput,
): Promise<PersistInterceptedMessageResult> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.interceptedMessage.findUnique({
      where: {
        connectedAccountId_providerMessageId: {
          connectedAccountId: input.account.id,
          providerMessageId: input.providerMessageId,
        },
      },
    });
    if (existing) {
      return { message: existing, idempotent: true };
    }

    const rules = await tx.urgencyRule.findMany({
      where: { userId: input.account.userId, active: true },
      orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
    });
    const matched = selectMatchingRule(rules, {
      sender: input.sender,
      subject: input.subject,
      body: input.body,
    });
    const ttlSeconds = matched?.ttlSeconds ?? DEFAULT_MESSAGE_TTL_SECONDS;
    const expiresAt = new Date(input.receivedAt.getTime() + ttlSeconds * 1000);

    try {
      const created = await tx.interceptedMessage.create({
        data: {
          userId: input.account.userId,
          connectedAccountId: input.account.id,
          urgencyRuleId: matched?.id ?? null,
          channel: input.channel,
          providerMessageId: input.providerMessageId,
          sender: input.sender,
          subject: input.subject,
          body: input.body,
          urgencyColor: matched?.color ?? DEFAULT_URGENCY_COLOR,
          receivedAt: input.receivedAt,
          expiresAt,
        },
      });
      return { message: created, idempotent: false };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const raced = await tx.interceptedMessage.findUnique({
          where: {
            connectedAccountId_providerMessageId: {
              connectedAccountId: input.account.id,
              providerMessageId: input.providerMessageId,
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

async function findActiveAccount(
  prisma: PrismaClient,
  provider: ConnectedAccountProvider,
  externalAccountId: string,
): Promise<ConnectedAccount | null> {
  const account = await prisma.connectedAccount.findUnique({
    where: {
      provider_externalAccountId: {
        provider,
        externalAccountId,
      },
    },
  });
  if (!account || !account.active) {
    return null;
  }
  return account;
}

function expectedOutlookClientState(
  account: ConnectedAccount,
  fallback: string | undefined,
): string | undefined {
  if (account.webhookClientState !== null && account.webhookClientState.length > 0) {
    return account.webhookClientState;
  }
  return fallback;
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
      body.provider === ConnectedAccountProvider.OUTLOOK &&
      body.webhookClientState === undefined &&
      ctx.env.OUTLOOK_WEBHOOK_CLIENT_STATE === undefined
    ) {
      throw badRequest(
        'Outlook accounts require webhookClientState',
        'OUTLOOK_CLIENT_STATE_REQUIRED',
      );
    }

    const externalAccountId = normalizeExternalAccountId(body.provider, body.externalAccountId);
    const webhookClientState =
      body.webhookClientState ??
      (body.provider === ConnectedAccountProvider.OUTLOOK
        ? (ctx.env.OUTLOOK_WEBHOOK_CLIENT_STATE ?? null)
        : null);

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
          provider_externalAccountId: {
            provider: body.provider,
            externalAccountId,
          },
        },
        create: {
          userId: body.userId,
          provider: body.provider,
          externalAccountId,
          webhookClientState,
          active: true,
        },
        update: {
          userId: body.userId,
          webhookClientState,
          active: true,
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
        where: { connectedAccountId: existing.id },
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
        name: body.name,
        matchField: body.matchField,
        matchValue: body.matchValue,
        color: body.color,
        priority: body.priority,
        ttlSeconds: body.ttlSeconds,
        active: body.active,
      },
    });

    return reply.code(201).send(serializeUrgencyRule(rule));
  });

  app.get('/rules', async (request, reply) => {
    const query = parseInput(listRulesQuerySchema, request.query);
    await requireUser(ctx.prisma, query.userId);

    const rules = await ctx.prisma.urgencyRule.findMany({
      where: {
        userId: query.userId,
        ...(query.active !== undefined ? { active: query.active } : {}),
      },
      orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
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

    const data: Prisma.UrgencyRuleUpdateInput = {};
    if (body.name !== undefined) {
      data.name = body.name;
    }
    if (body.matchField !== undefined) {
      data.matchField = body.matchField;
    }
    if (body.matchValue !== undefined) {
      data.matchValue = body.matchValue;
    }
    if (body.color !== undefined) {
      data.color = body.color;
    }
    if (body.priority !== undefined) {
      data.priority = body.priority;
    }
    if (body.ttlSeconds !== undefined) {
      data.ttlSeconds = body.ttlSeconds;
    }
    if (body.active !== undefined) {
      data.active = body.active;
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
        expiresAt: { gt: now },
        ...(query.channel !== undefined ? { channel: query.channel } : {}),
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
      userId: query.userId,
      messages: messages.map(serializeInterceptedMessage),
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
    const account = await findActiveAccount(
      ctx.prisma,
      ConnectedAccountProvider.TWILIO_SMS,
      to,
    );
    if (!account) {
      return reply.code(200).type('text/xml; charset=utf-8').send('<Response></Response>');
    }

    const persisted = await persistInterceptedMessage(ctx.prisma, {
      account,
      channel: InterceptedMessageChannel.SMS,
      providerMessageId: body.MessageSid,
      sender: normalizePhoneNumber(body.From),
      subject: null,
      body: body.Body,
      receivedAt: ctx.now(),
    });

    reply.header('X-Yaytif-Message-Id', persisted.message.id);
    return reply.code(200).type('text/xml; charset=utf-8').send('<Response></Response>');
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

    const body = parseInput(gmailPubSubBodySchema, request.body);
    const pushData = parseGmailPushData(body.message.data);
    const mailbox = pushData.emailAddress.trim().toLowerCase();
    const account = await findActiveAccount(
      ctx.prisma,
      ConnectedAccountProvider.GMAIL,
      mailbox,
    );
    if (!account) {
      return reply.code(204).send();
    }

    const providerMessageId =
      pushData.id ??
      body.message.messageId ??
      body.message.message_id ??
      (pushData.historyId !== undefined ? `history:${String(pushData.historyId)}` : mailbox);
    const sender = pushData.from?.trim() ?? mailbox;
    const subject = pushData.subject?.trim() || 'Gmail mailbox update';
    const text =
      pushData.body?.trim() ||
      pushData.snippet?.trim() ||
      (pushData.historyId !== undefined
        ? `Gmail history ${String(pushData.historyId)}`
        : 'Gmail mailbox update');

    const persisted = await persistInterceptedMessage(ctx.prisma, {
      account,
      channel: InterceptedMessageChannel.EMAIL,
      providerMessageId,
      sender,
      subject,
      body: text,
      receivedAt: ctx.now(),
    });

    return reply.code(200).send({
      status: persisted.idempotent ? 'already_processed' : 'accepted',
      idempotent: persisted.idempotent,
      messageId: persisted.message.id,
    });
  });

  const handleOutlookWebhook = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseInput(outlookValidationQuerySchema, request.query);
    if (query.validationToken !== undefined) {
      return sendOutlookValidation(reply, query.validationToken);
    }

    if (request.method === 'GET') {
      throw badRequest('Outlook validationToken is required for subscription handshake', 'VALIDATION_TOKEN_REQUIRED');
    }

    const body = parseInput(outlookWebhookBodySchema, request.body);
    const acceptedIds: string[] = [];

    for (const notification of body.value) {
      const mailbox =
        notification.mailbox ?? extractEmailFromResource(notification.resource) ?? undefined;
      const account =
        mailbox !== undefined
          ? await findActiveAccount(ctx.prisma, ConnectedAccountProvider.OUTLOOK, mailbox)
          : await ctx.prisma.connectedAccount.findFirst({
              where: {
                provider: ConnectedAccountProvider.OUTLOOK,
                active: true,
                webhookClientState: notification.clientState ?? '',
              },
            });

      if (!account) {
        throw unauthorized(
          'Outlook notification clientState does not match a connected mailbox',
          'INVALID_CLIENT_STATE',
        );
      }

      const expectedState = expectedOutlookClientState(
        account,
        ctx.env.OUTLOOK_WEBHOOK_CLIENT_STATE,
      );
      if (expectedState === undefined || notification.clientState === undefined) {
        throw unauthorized('Outlook notification clientState is required', 'INVALID_CLIENT_STATE');
      }
      if (!secretsEqual(expectedState, notification.clientState)) {
        throw unauthorized('Outlook notification clientState mismatch', 'INVALID_CLIENT_STATE');
      }

      const providerMessageId =
        notification.resourceData?.id ??
        lastResourceSegment(notification.resource) ??
        notification.subscriptionId ??
        account.externalAccountId;
      const sender = notification.from?.trim() ?? account.externalAccountId;
      const subject = notification.subject?.trim() || 'Outlook mailbox update';
      const text = notification.body?.trim() || notification.resource || 'Outlook mailbox update';

      const persisted = await persistInterceptedMessage(ctx.prisma, {
        account,
        channel: InterceptedMessageChannel.EMAIL,
        providerMessageId,
        sender,
        subject,
        body: text,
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
