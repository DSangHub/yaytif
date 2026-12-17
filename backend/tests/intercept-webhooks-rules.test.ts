import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { ChannelType, UrgencyColor } from '@prisma/client';
import { buildApp } from '../src/app.js';
import { decryptSecret } from '../src/lib/tokenCrypto.js';
import {
  classifyMessage,
  DEFAULT_BLUE_AUTO_DELETE_MINS,
  DEFAULT_TIMERS_MINS,
  DEFAULT_URGENCY_COLOR,
  EMPTY_TWIML,
  startExpirySweeper,
  sweepExpiredMessages,
} from '../src/routes/intercept.js';
import { createMockPrisma } from './helpers/mockPrisma.js';
import { createTestEnv } from './helpers/testEnv.js';

const TEST_ENCRYPTION_KEY = 'a'.repeat(64);

function encodeGmailPush(payload: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');
}

describe('Intercept webhooks, urgency rules, unified feed, and expiry sweeper', () => {
  let app: FastifyInstance | undefined;
  let sweeperStop: (() => void) | undefined;

  afterEach(async () => {
    if (sweeperStop) {
      sweeperStop();
      sweeperStop = undefined;
    }
    if (app) {
      await app.close();
      app = undefined;
    }
  });

  it('connects SMS/email accounts, encrypts OAuth tokens, and rejects Android vault fields', async () => {
    const mock = createMockPrisma();
    const user = mock.seedUser({ countryCode: 'BR' });
    app = await buildApp({
      env: createTestEnv({
        OUTLOOK_WEBHOOK_CLIENT_STATE: 'outlook-client-state',
        TOKEN_ENCRYPTION_KEY: TEST_ENCRYPTION_KEY,
      }),
      prisma: mock.prisma,
    });

    const connectRes = await app.inject({
      method: 'POST',
      url: '/api/v1/accounts',
      payload: {
        userId: user.id,
        channel: ChannelType.SMS_TWILIO,
        address: '+55 11 99999-0001',
      },
    });
    expect(connectRes.statusCode).toBe(200);
    expect(connectRes.json()).toMatchObject({
      userId: user.id,
      channel: ChannelType.SMS_TWILIO,
      address: '+5511999990001',
    });
    expect(connectRes.json()).not.toHaveProperty('accessTokenEnc');
    expect(connectRes.json()).not.toHaveProperty('refreshTokenEnc');
    expect(connectRes.json()).not.toHaveProperty('accessToken');

    const gmailRes = await app.inject({
      method: 'POST',
      url: '/api/v1/accounts',
      payload: {
        userId: user.id,
        channel: ChannelType.EMAIL_GMAIL,
        address: 'User@Example.com',
        accessToken: 'gmail-access',
        refreshToken: 'gmail-refresh',
        watchHistoryId: '1001',
      },
    });
    expect(gmailRes.statusCode).toBe(200);
    expect(gmailRes.json().address).toBe('user@example.com');
    const storedGmail = [...mock.state.connectedAccounts.values()].find(
      (account) => account.channel === ChannelType.EMAIL_GMAIL,
    );
    expect(storedGmail?.accessTokenEnc).toBeTruthy();
    expect(decryptSecret(storedGmail!.accessTokenEnc!, TEST_ENCRYPTION_KEY)).toBe('gmail-access');
    expect(decryptSecret(storedGmail!.refreshTokenEnc!, TEST_ENCRYPTION_KEY)).toBe('gmail-refresh');

    const outlookRes = await app.inject({
      method: 'POST',
      url: '/api/v1/accounts',
      payload: {
        userId: user.id,
        channel: ChannelType.EMAIL_OUTLOOK,
        address: 'inbox@contoso.com',
        subscriptionId: 'sub-connect',
      },
    });
    expect(outlookRes.statusCode).toBe(200);
    expect(outlookRes.json().subscriptionId).toBe('sub-connect');

    const listRes = await app.inject({
      method: 'GET',
      url: `/api/v1/accounts?userId=${user.id}`,
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().count).toBe(3);
    for (const account of listRes.json().accounts) {
      expect(account).not.toHaveProperty('accessTokenEnc');
      expect(account).not.toHaveProperty('refreshTokenEnc');
    }

    const privacyRes = await app.inject({
      method: 'POST',
      url: '/api/v1/accounts',
      payload: {
        userId: user.id,
        channel: ChannelType.EMAIL_GMAIL,
        address: 'alerts@example.com',
        notificationTitle: 'WhatsApp ping',
        senderName: 'Alice',
      },
    });
    expect(privacyRes.statusCode).toBe(400);
    expect(privacyRes.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('supports urgency color rule CRUD and rejects Android notification metadata', async () => {
    const mock = createMockPrisma();
    const user = mock.seedUser();
    app = await buildApp({ env: createTestEnv(), prisma: mock.prisma });

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/rules',
      payload: {
        userId: user.id,
        matchKeyword: 'otp',
        color: UrgencyColor.RED,
        priorityOrder: 1,
      },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created).toMatchObject({
      userId: user.id,
      matchKeyword: 'otp',
      color: UrgencyColor.RED,
      autoDeleteMins: null,
      priorityOrder: 1,
    });

    const amberRes = await app.inject({
      method: 'POST',
      url: '/api/v1/rules',
      payload: {
        userId: user.id,
        matchSender: '@chase.com',
        color: UrgencyColor.AMBER,
      },
    });
    expect(amberRes.statusCode).toBe(201);
    expect(amberRes.json().autoDeleteMins).toBeNull();

    const blueRes = await app.inject({
      method: 'POST',
      url: '/api/v1/rules',
      payload: {
        userId: user.id,
        matchKeyword: 'sale',
        color: UrgencyColor.BLUE,
      },
    });
    expect(blueRes.statusCode).toBe(201);
    expect(blueRes.json().autoDeleteMins).toBeNull();

    const listRes = await app.inject({
      method: 'GET',
      url: `/api/v1/rules?userId=${user.id}`,
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().count).toBe(3);
    expect(listRes.json().rules[0].id).toBe(created.id);

    const getRes = await app.inject({
      method: 'GET',
      url: `/api/v1/rules/${created.id}`,
    });
    expect(getRes.statusCode).toBe(200);
    expect(getRes.json().matchKeyword).toBe('otp');

    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/rules/${created.id}`,
      payload: {
        color: UrgencyColor.AMBER,
        autoDeleteMins: 60,
      },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json()).toMatchObject({
      id: created.id,
      color: UrgencyColor.AMBER,
      autoDeleteMins: 60,
    });

    const privacyRes = await app.inject({
      method: 'POST',
      url: '/api/v1/rules',
      payload: {
        userId: user.id,
        matchKeyword: 'secret',
        color: UrgencyColor.GREEN,
        notificationBody: 'Android vault text',
      },
    });
    expect(privacyRes.statusCode).toBe(400);
    expect(privacyRes.json().error.code).toBe('VALIDATION_ERROR');

    const deleteRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/rules/${created.id}`,
    });
    expect(deleteRes.statusCode).toBe(200);
    expect(deleteRes.json()).toEqual({ id: created.id, deleted: true });

    const missingRes = await app.inject({
      method: 'GET',
      url: `/api/v1/rules/${created.id}`,
    });
    expect(missingRes.statusCode).toBe(404);
    expect(missingRes.json().error.code).toBe('URGENCY_RULE_NOT_FOUND');
  });

  it('ingests Twilio inbound SMS, applies urgency color, and is idempotent on MessageSid', async () => {
    const fixedNow = new Date('2026-12-16T18:00:00.000Z');
    const mock = createMockPrisma(() => fixedNow);
    const user = mock.seedUser();
    mock.seedConnectedAccount({
      userId: user.id,
      channel: ChannelType.SMS_TWILIO,
      address: '+15551234567',
    });
    mock.seedUrgencyRule({
      userId: user.id,
      matchKeyword: 'OTP',
      color: UrgencyColor.RED,
      priorityOrder: 1,
      autoDeleteMins: null,
    });
    app = await buildApp({
      env: createTestEnv(),
      prisma: mock.prisma,
      now: () => fixedNow,
    });

    const formBody = new URLSearchParams({
      MessageSid: 'SM1234567890',
      From: '+15559876543',
      To: '+1 555 123 4567',
      Body: 'Your OTP is 482911',
      AccountSid: 'ACxxxxxxxx',
    }).toString();

    const firstRes = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/sms/twilio',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: formBody,
    });
    expect(firstRes.statusCode).toBe(200);
    expect(firstRes.body).toBe(EMPTY_TWIML);
    expect(mock.state.interceptedMessages.size).toBe(1);

    const stored = [...mock.state.interceptedMessages.values()][0];
    expect(stored).toMatchObject({
      userId: user.id,
      channel: ChannelType.SMS_TWILIO,
      externalId: 'SM1234567890',
      sender: '+15559876543',
      snippet: 'Your OTP is 482911',
      color: UrgencyColor.RED,
      expiresAt: null,
    });

    const duplicateRes = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/sms/twilio',
      payload: {
        MessageSid: 'SM1234567890',
        From: '+15559876543',
        To: '+15551234567',
        Body: 'Your OTP is 482911',
      },
    });
    expect(duplicateRes.statusCode).toBe(200);
    expect(duplicateRes.body).toBe(EMPTY_TWIML);
    expect(mock.state.interceptedMessages.size).toBe(1);

    const invalidRes = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/sms/twilio',
      payload: { From: '+15559876543', To: '+15551234567' },
    });
    expect(invalidRes.statusCode).toBe(400);
    expect(invalidRes.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('acks unknown Twilio destinations without storing a message', async () => {
    const mock = createMockPrisma();
    app = await buildApp({ env: createTestEnv(), prisma: mock.prisma });

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/sms/twilio',
      payload: {
        MessageSid: 'SMunknown',
        From: '+15550000001',
        To: '+15550000002',
        Body: 'hello',
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe(EMPTY_TWIML);
    expect(mock.state.interceptedMessages.size).toBe(0);
  });

  it('truncates Twilio snippet to 280 characters', async () => {
    const mock = createMockPrisma();
    const user = mock.seedUser();
    mock.seedConnectedAccount({
      userId: user.id,
      channel: ChannelType.SMS_TWILIO,
      address: '+15551234567',
    });
    app = await buildApp({ env: createTestEnv(), prisma: mock.prisma });

    const body = `${'x'.repeat(280)}TAIL`;
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/sms/twilio',
      payload: {
        MessageSid: 'SMlong',
        From: '+15559876543',
        To: '+15551234567',
        Body: body,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe(EMPTY_TWIML);
    const stored = [...mock.state.interceptedMessages.values()][0];
    expect(stored?.snippet).toBe('x'.repeat(280));
    expect(stored?.color).toBe(UrgencyColor.BLUE);
    expect(stored?.expiresAt).not.toBeNull();
    expect(stored!.expiresAt!.getTime() - stored!.receivedAt.getTime()).toBe(
      DEFAULT_BLUE_AUTO_DELETE_MINS * 60_000,
    );
  });

  it('classifies by sender OR keyword and applies DEFAULT_TIMERS_MINS', async () => {
    const fixedNow = new Date('2026-12-16T18:30:00.000Z');
    const mock = createMockPrisma(() => fixedNow);
    const user = mock.seedUser();
    mock.seedUrgencyRule({
      userId: user.id,
      matchSender: '@chase.com',
      matchKeyword: 'otp',
      color: UrgencyColor.AMBER,
      priorityOrder: 5,
      autoDeleteMins: null,
    });
    mock.seedUrgencyRule({
      userId: user.id,
      matchKeyword: 'sale',
      color: UrgencyColor.GREEN,
      priorityOrder: 20,
      autoDeleteMins: null,
    });

    const senderHit = await classifyMessage(
      mock.prisma,
      user.id,
      'alerts@chase.com',
      'hello world',
      fixedNow,
    );
    expect(senderHit.color).toBe(UrgencyColor.AMBER);
    expect(senderHit.expiresAt?.toISOString()).toBe('2026-12-17T18:30:00.000Z');

    const keywordHit = await classifyMessage(
      mock.prisma,
      user.id,
      'promo@shop.com',
      'Summer SALE today',
      fixedNow,
    );
    expect(keywordHit.color).toBe(UrgencyColor.GREEN);
    expect(keywordHit.expiresAt?.getTime()).toBe(
      fixedNow.getTime() + DEFAULT_TIMERS_MINS[UrgencyColor.GREEN]! * 60_000,
    );

    const unmatched = await classifyMessage(mock.prisma, user.id, 'friend', 'hi', fixedNow);
    expect(unmatched.color).toBe(UrgencyColor.BLUE);
    expect(unmatched.expiresAt?.getTime()).toBe(
      fixedNow.getTime() + DEFAULT_TIMERS_MINS[UrgencyColor.BLUE]! * 60_000,
    );
  });

  it('acks Gmail Pub/Sub immediately, updates historyId, and returns queued', async () => {
    const fixedNow = new Date('2026-12-16T19:00:00.000Z');
    const mock = createMockPrisma(() => fixedNow);
    const user = mock.seedUser();
    const account = mock.seedConnectedAccount({
      userId: user.id,
      channel: ChannelType.EMAIL_GMAIL,
      address: 'ops@example.com',
      watchHistoryId: '1',
    });
    mock.seedUrgencyRule({
      userId: user.id,
      matchKeyword: 'invoice',
      color: UrgencyColor.AMBER,
      autoDeleteMins: 120,
    });
    app = await buildApp({
      env: createTestEnv(),
      prisma: mock.prisma,
      now: () => fixedNow,
    });

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/email/gmail',
      payload: {
        message: {
          data: encodeGmailPush({
            emailAddress: 'Ops@Example.com',
            historyId: '998877',
            id: 'gmail-msg-1',
            from: 'billing@vendor.com',
            subject: 'Invoice overdue',
            snippet: 'Please pay invoice 441',
          }),
          messageId: 'pubsub-1',
        },
        subscription: 'projects/yaytif/subscriptions/gmail-push',
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ queued: true });
    expect(mock.state.interceptedMessages.size).toBe(0);
    expect(mock.state.connectedAccounts.get(account.id)?.watchHistoryId).toBe('998877');

    const missingDataRes = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/email/gmail',
      payload: { message: { messageId: 'pubsub-missing' } },
    });
    expect(missingDataRes.statusCode).toBe(204);

    const unknownMailboxRes = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/email/gmail',
      payload: {
        message: {
          data: encodeGmailPush({ emailAddress: 'nobody@example.com', historyId: '2' }),
        },
      },
    });
    expect(unknownMailboxRes.statusCode).toBe(204);

    const invalidRes = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/email/gmail',
      payload: { message: { data: '%%%not-json%%%' } },
    });
    expect(invalidRes.statusCode).toBe(400);
  });

  it('validates Outlook Graph subscriptions and rejects mismatched clientState', async () => {
    const mock = createMockPrisma();
    const user = mock.seedUser();
    const account = mock.seedConnectedAccount({
      userId: user.id,
      channel: ChannelType.EMAIL_OUTLOOK,
      address: 'inbox@contoso.com',
    });
    app = await buildApp({
      env: createTestEnv({ OUTLOOK_WEBHOOK_CLIENT_STATE: 'graph-secret-state' }),
      prisma: mock.prisma,
    });

    const handshakeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/email/outlook?validationToken=graph-handshake-token',
    });
    expect(handshakeRes.statusCode).toBe(200);
    expect(handshakeRes.body).toBe('graph-handshake-token');
    expect(handshakeRes.headers['content-type']).toMatch(/text\/plain/);

    const getHandshakeRes = await app.inject({
      method: 'GET',
      url: '/api/v1/webhooks/email/outlook?validationToken=get-handshake',
    });
    expect(getHandshakeRes.statusCode).toBe(200);
    expect(getHandshakeRes.body).toBe('get-handshake');

    const mismatchRes = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/email/outlook',
      payload: {
        value: [
          {
            subscriptionId: 'sub-1',
            clientState: 'wrong-state',
            changeType: 'created',
            resource: 'Users/inbox@contoso.com/Messages/AAMkAGI1',
            resourceData: { id: 'AAMkAGI1' },
            mailbox: 'inbox@contoso.com',
            from: 'alerts@bank.com',
            subject: 'Wire received',
            body: 'Funds posted',
          },
        ],
      },
    });
    expect(mismatchRes.statusCode).toBe(401);
    expect(mismatchRes.json().error.code).toBe('INVALID_CLIENT_STATE');
    expect(mock.state.interceptedMessages.size).toBe(0);

    const acceptRes = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/email/outlook',
      payload: {
        value: [
          {
            subscriptionId: 'sub-1',
            clientState: 'graph-secret-state',
            changeType: 'created',
            resource: 'Users/inbox@contoso.com/Messages/AAMkAGI1',
            resourceData: { id: 'AAMkAGI1' },
            mailbox: 'inbox@contoso.com',
            from: 'alerts@bank.com',
            subject: 'Wire received',
            body: 'Funds posted',
          },
        ],
      },
    });
    expect(acceptRes.statusCode).toBe(202);
    expect(acceptRes.json().count).toBe(1);
    const stored = [...mock.state.interceptedMessages.values()][0];
    expect(stored).toBeDefined();
    expect(stored).toMatchObject({
      channel: ChannelType.EMAIL_OUTLOOK,
      externalId: 'AAMkAGI1',
      sender: 'alerts@bank.com',
      subject: 'Wire received',
      snippet: 'Funds posted',
      color: DEFAULT_URGENCY_COLOR,
    });
    expect(stored!.expiresAt).not.toBeNull();
    expect(stored!.expiresAt!.getTime() - stored!.receivedAt.getTime()).toBe(
      DEFAULT_BLUE_AUTO_DELETE_MINS * 60_000,
    );
    expect(mock.state.connectedAccounts.get(account.id)?.subscriptionId).toBe('sub-1');
  });

  it('returns a unified non-expired SMS/email feed and keeps Android vault APIs absent', async () => {
    const fixedNow = new Date('2026-12-16T20:00:00.000Z');
    const mock = createMockPrisma(() => fixedNow);
    const user = mock.seedUser();
    const otherUser = mock.seedUser({ phoneHash: 'other-user-hash' });
    mock.seedConnectedAccount({
      userId: user.id,
      channel: ChannelType.SMS_TWILIO,
      address: '+15551110000',
    });
    mock.seedConnectedAccount({
      userId: user.id,
      channel: ChannelType.EMAIL_GMAIL,
      address: 'user@example.com',
    });
    const liveSms = mock.seedInterceptedMessage({
      userId: user.id,
      channel: ChannelType.SMS_TWILIO,
      externalId: 'sms-live',
      snippet: 'SMS live',
      receivedAt: new Date('2026-12-16T19:50:00.000Z'),
      expiresAt: new Date('2026-12-16T21:00:00.000Z'),
    });
    const liveMail = mock.seedInterceptedMessage({
      userId: user.id,
      channel: ChannelType.EMAIL_GMAIL,
      externalId: 'mail-live',
      subject: 'Email live',
      snippet: 'Email body',
      receivedAt: new Date('2026-12-16T19:55:00.000Z'),
      expiresAt: new Date('2026-12-16T22:00:00.000Z'),
    });
    const neverExpires = mock.seedInterceptedMessage({
      userId: user.id,
      channel: ChannelType.EMAIL_GMAIL,
      externalId: 'mail-keep',
      color: UrgencyColor.RED,
      snippet: 'VIP keep',
      receivedAt: new Date('2026-12-16T19:40:00.000Z'),
      expiresAt: null,
    });
    mock.seedInterceptedMessage({
      userId: user.id,
      channel: ChannelType.SMS_TWILIO,
      externalId: 'sms-expired',
      receivedAt: new Date('2026-12-16T10:00:00.000Z'),
      expiresAt: new Date('2026-12-16T19:59:59.000Z'),
    });
    mock.seedInterceptedMessage({
      userId: otherUser.id,
      channel: ChannelType.SMS_TWILIO,
      externalId: 'other-user',
      expiresAt: new Date('2026-12-17T00:00:00.000Z'),
    });

    app = await buildApp({
      env: createTestEnv(),
      prisma: mock.prisma,
      now: () => fixedNow,
    });

    const feedRes = await app.inject({
      method: 'GET',
      url: `/api/v1/messages?userId=${user.id}`,
    });
    expect(feedRes.statusCode).toBe(200);
    const feed = feedRes.json();
    expect(feed.count).toBe(3);
    expect(feed.messages.map((item: { id: string }) => item.id)).toEqual([
      liveMail.id,
      liveSms.id,
      neverExpires.id,
    ]);
    expect(feed.messages[0].channel).toBe(ChannelType.EMAIL_GMAIL);
    expect(feed.messages[1].channel).toBe(ChannelType.SMS_TWILIO);
    expect(feed.messages[2].expiresAt).toBeNull();

    const smsOnlyRes = await app.inject({
      method: 'GET',
      url: `/api/v1/messages?userId=${user.id}&channel=SMS_TWILIO`,
    });
    expect(smsOnlyRes.json().messages.map((item: { id: string }) => item.id)).toEqual([liveSms.id]);

    const leakQueryRes = await app.inject({
      method: 'GET',
      url: `/api/v1/messages?userId=${user.id}&notificationTitle=leak`,
    });
    expect(leakQueryRes.statusCode).toBe(400);

    const missingRouteRes = await app.inject({
      method: 'POST',
      url: '/api/v1/notifications',
      payload: {
        notificationTitle: 'WhatsApp',
        notificationBody: 'secret',
        senderName: 'Alice',
      },
    });
    expect(missingRouteRes.statusCode).toBe(404);

    const androidIngestRes = await app.inject({
      method: 'POST',
      url: '/api/v1/messages',
      payload: {
        userId: user.id,
        notificationTitle: 'WhatsApp',
        notificationBody: 'secret',
        senderName: 'Alice',
      },
    });
    expect(androidIngestRes.statusCode).toBe(404);
  });

  it('deletes intercepted messages whose expiresAt is <= now and keeps never-delete rows', async () => {
    const fixedNow = new Date('2026-12-16T21:00:00.000Z');
    const mock = createMockPrisma(() => fixedNow);
    const user = mock.seedUser();
    mock.seedInterceptedMessage({
      userId: user.id,
      channel: ChannelType.SMS_TWILIO,
      externalId: 'expired-equal',
      expiresAt: new Date('2026-12-16T21:00:00.000Z'),
    });
    mock.seedInterceptedMessage({
      userId: user.id,
      channel: ChannelType.SMS_TWILIO,
      externalId: 'expired-past',
      expiresAt: new Date('2026-12-16T20:59:59.000Z'),
    });
    const live = mock.seedInterceptedMessage({
      userId: user.id,
      channel: ChannelType.SMS_TWILIO,
      externalId: 'still-live',
      expiresAt: new Date('2026-12-16T21:00:01.000Z'),
    });
    const keep = mock.seedInterceptedMessage({
      userId: user.id,
      channel: ChannelType.EMAIL_GMAIL,
      externalId: 'never-delete',
      expiresAt: null,
    });

    const result = await sweepExpiredMessages(mock.prisma, fixedNow);
    expect(result.deletedCount).toBe(2);
    expect([...mock.state.interceptedMessages.keys()].sort()).toEqual([keep.id, live.id].sort());

    mock.seedInterceptedMessage({
      userId: user.id,
      channel: ChannelType.SMS_TWILIO,
      externalId: 'interval-expired',
      expiresAt: new Date('2026-12-16T20:00:00.000Z'),
    });

    const sweeper = startExpirySweeper({
      prisma: mock.prisma,
      now: () => fixedNow,
      intervalMs: 15,
    });
    sweeperStop = sweeper.stop;
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    sweeper.stop();
    sweeperStop = undefined;

    expect(
      [...mock.state.interceptedMessages.values()].map((message) => message.externalId).sort(),
    ).toEqual(['never-delete', 'still-live']);
  });

  it('enforces optional webhook secrets when configured', async () => {
    const mock = createMockPrisma();
    const user = mock.seedUser();
    mock.seedConnectedAccount({
      userId: user.id,
      channel: ChannelType.EMAIL_GMAIL,
      address: 'secure@example.com',
    });
    app = await buildApp({
      env: createTestEnv({
        TWILIO_AUTH_TOKEN: 'twilio-secret',
        GMAIL_PUBSUB_TOKEN: 'gmail-secret',
      }),
      prisma: mock.prisma,
    });

    const twilioRes = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/sms/twilio',
      payload: {
        MessageSid: 'SM-secure',
        From: '+15550001111',
        To: '+15550002222',
        Body: 'hi',
      },
    });
    expect(twilioRes.statusCode).toBe(401);
    expect(twilioRes.json().error.code).toBe('INVALID_TWILIO_SIGNATURE');

    const gmailRes = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/email/gmail',
      payload: {
        message: {
          data: encodeGmailPush({ emailAddress: 'secure@example.com', historyId: '1' }),
        },
      },
    });
    expect(gmailRes.statusCode).toBe(401);
    expect(gmailRes.json().error.code).toBe('INVALID_GMAIL_PUBSUB_TOKEN');

    const gmailOkRes = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/email/gmail?token=gmail-secret',
      payload: {
        message: {
          data: encodeGmailPush({
            emailAddress: 'secure@example.com',
            historyId: '1',
            id: 'gmail-secure-1',
          }),
        },
      },
    });
    expect(gmailOkRes.statusCode).toBe(200);
    expect(gmailOkRes.json()).toEqual({ queued: true });
    expect(mock.state.connectedAccounts.size).toBe(1);
  });

  it('returns at most 100 unexpired messages ordered by receivedAt desc', async () => {
    const fixedNow = new Date('2026-12-16T22:00:00.000Z');
    const mock = createMockPrisma(() => fixedNow);
    const user = mock.seedUser();
    for (let index = 0; index < 101; index += 1) {
      mock.seedInterceptedMessage({
        userId: user.id,
        channel: ChannelType.SMS_TWILIO,
        externalId: `sms-${index}`,
        receivedAt: new Date(fixedNow.getTime() - index * 1000),
        expiresAt: new Date(fixedNow.getTime() + 60_000),
      });
    }
    app = await buildApp({
      env: createTestEnv(),
      prisma: mock.prisma,
      now: () => fixedNow,
    });

    const feedRes = await app.inject({
      method: 'GET',
      url: `/api/v1/messages?userId=${user.id}`,
    });
    expect(feedRes.statusCode).toBe(200);
    const feed = feedRes.json();
    expect(feed.messages).toHaveLength(100);
    expect(feed.messages[0].externalId).toBe('sms-0');
    expect(feed.messages[99].externalId).toBe('sms-99');
  });
});
