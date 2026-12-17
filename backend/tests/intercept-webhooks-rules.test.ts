import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  ConnectedAccountProvider,
  InterceptedMessageChannel,
  UrgencyMatchField,
} from '@prisma/client';
import { buildApp } from '../src/app.js';
import {
  DEFAULT_MESSAGE_TTL_SECONDS,
  DEFAULT_URGENCY_COLOR,
  startExpirySweeper,
  sweepExpiredMessages,
} from '../src/routes/intercept.js';
import { createMockPrisma } from './helpers/mockPrisma.js';
import { createTestEnv } from './helpers/testEnv.js';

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

  it('connects SMS/email accounts and lists them without exposing Android vault fields', async () => {
    const mock = createMockPrisma();
    const user = mock.seedUser({ countryCode: 'BR' });
    app = await buildApp({ env: createTestEnv(), prisma: mock.prisma });

    const connectRes = await app.inject({
      method: 'POST',
      url: '/api/v1/accounts',
      payload: {
        userId: user.id,
        provider: ConnectedAccountProvider.TWILIO_SMS,
        externalAccountId: '+55 11 99999-0001',
      },
    });
    expect(connectRes.statusCode).toBe(200);
    expect(connectRes.json()).toMatchObject({
      userId: user.id,
      provider: ConnectedAccountProvider.TWILIO_SMS,
      externalAccountId: '+5511999990001',
      active: true,
    });
    expect(connectRes.json()).not.toHaveProperty('webhookClientState');

    const outlookRes = await app.inject({
      method: 'POST',
      url: '/api/v1/accounts',
      payload: {
        userId: user.id,
        provider: ConnectedAccountProvider.OUTLOOK,
        externalAccountId: 'User@Example.com',
        webhookClientState: 'outlook-client-state',
      },
    });
    expect(outlookRes.statusCode).toBe(200);
    expect(outlookRes.json().externalAccountId).toBe('user@example.com');

    const listRes = await app.inject({
      method: 'GET',
      url: `/api/v1/accounts?userId=${user.id}`,
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().count).toBe(2);

    const privacyRes = await app.inject({
      method: 'POST',
      url: '/api/v1/accounts',
      payload: {
        userId: user.id,
        provider: ConnectedAccountProvider.GMAIL,
        externalAccountId: 'alerts@example.com',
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
        name: 'OTP urgent',
        matchField: UrgencyMatchField.KEYWORD,
        matchValue: 'otp',
        color: '#EF4444',
        priority: 10,
        ttlSeconds: 3600,
      },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created).toMatchObject({
      userId: user.id,
      name: 'OTP urgent',
      matchField: UrgencyMatchField.KEYWORD,
      matchValue: 'otp',
      color: '#EF4444',
      priority: 10,
      ttlSeconds: 3600,
      active: true,
    });

    const listRes = await app.inject({
      method: 'GET',
      url: `/api/v1/rules?userId=${user.id}`,
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().count).toBe(1);
    expect(listRes.json().rules[0].id).toBe(created.id);

    const getRes = await app.inject({
      method: 'GET',
      url: `/api/v1/rules/${created.id}`,
    });
    expect(getRes.statusCode).toBe(200);
    expect(getRes.json().name).toBe('OTP urgent');

    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/rules/${created.id}`,
      payload: {
        color: '#F59E0B',
        active: false,
      },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json()).toMatchObject({
      id: created.id,
      color: '#F59E0B',
      active: false,
    });

    const inactiveListRes = await app.inject({
      method: 'GET',
      url: `/api/v1/rules?userId=${user.id}&active=true`,
    });
    expect(inactiveListRes.json().count).toBe(0);

    const privacyRes = await app.inject({
      method: 'POST',
      url: '/api/v1/rules',
      payload: {
        userId: user.id,
        name: 'leak',
        matchField: UrgencyMatchField.BODY,
        matchValue: 'secret',
        color: '#10B981',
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
    const account = mock.seedConnectedAccount({
      userId: user.id,
      provider: ConnectedAccountProvider.TWILIO_SMS,
      externalAccountId: '+15551234567',
    });
    mock.seedUrgencyRule({
      userId: user.id,
      name: 'Bank OTP',
      matchField: UrgencyMatchField.KEYWORD,
      matchValue: 'OTP',
      color: '#DC2626',
      priority: 1,
      ttlSeconds: 1800,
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
    expect(firstRes.body).toBe('<Response></Response>');
    expect(mock.state.interceptedMessages.size).toBe(1);

    const stored = [...mock.state.interceptedMessages.values()][0];
    expect(stored).toMatchObject({
      userId: user.id,
      connectedAccountId: account.id,
      channel: InterceptedMessageChannel.SMS,
      providerMessageId: 'SM1234567890',
      sender: '+15559876543',
      body: 'Your OTP is 482911',
      urgencyColor: '#DC2626',
    });
    expect(stored?.expiresAt.toISOString()).toBe('2026-12-16T18:30:00.000Z');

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
    expect(mock.state.interceptedMessages.size).toBe(0);
  });

  it('decodes Gmail Pub/Sub push payloads and stores email feed items', async () => {
    const fixedNow = new Date('2026-12-16T19:00:00.000Z');
    const mock = createMockPrisma(() => fixedNow);
    const user = mock.seedUser();
    mock.seedConnectedAccount({
      userId: user.id,
      provider: ConnectedAccountProvider.GMAIL,
      externalAccountId: 'ops@example.com',
    });
    mock.seedUrgencyRule({
      userId: user.id,
      matchField: UrgencyMatchField.SUBJECT,
      matchValue: 'invoice',
      color: '#2563EB',
      ttlSeconds: 7200,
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
    expect(res.json()).toMatchObject({
      status: 'accepted',
      idempotent: false,
    });

    const stored = [...mock.state.interceptedMessages.values()][0];
    expect(stored).toMatchObject({
      channel: InterceptedMessageChannel.EMAIL,
      providerMessageId: 'gmail-msg-1',
      sender: 'billing@vendor.com',
      subject: 'Invoice overdue',
      body: 'Please pay invoice 441',
      urgencyColor: '#2563EB',
    });
    expect(stored?.expiresAt.toISOString()).toBe('2026-12-16T21:00:00.000Z');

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
    mock.seedConnectedAccount({
      userId: user.id,
      provider: ConnectedAccountProvider.OUTLOOK,
      externalAccountId: 'inbox@contoso.com',
      webhookClientState: 'graph-secret-state',
    });
    app = await buildApp({ env: createTestEnv(), prisma: mock.prisma });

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
      channel: InterceptedMessageChannel.EMAIL,
      providerMessageId: 'AAMkAGI1',
      sender: 'alerts@bank.com',
      subject: 'Wire received',
      body: 'Funds posted',
      urgencyColor: DEFAULT_URGENCY_COLOR,
    });
    expect(stored!.expiresAt.getTime() - stored!.receivedAt.getTime()).toBe(
      DEFAULT_MESSAGE_TTL_SECONDS * 1000,
    );
  });

  it('returns a unified non-expired SMS/email feed and keeps Android vault APIs absent', async () => {
    const fixedNow = new Date('2026-12-16T20:00:00.000Z');
    const mock = createMockPrisma(() => fixedNow);
    const user = mock.seedUser();
    const otherUser = mock.seedUser({ phoneHash: 'other-user-hash' });
    const smsAccount = mock.seedConnectedAccount({
      userId: user.id,
      provider: ConnectedAccountProvider.TWILIO_SMS,
      externalAccountId: '+15551110000',
    });
    const mailAccount = mock.seedConnectedAccount({
      userId: user.id,
      provider: ConnectedAccountProvider.GMAIL,
      externalAccountId: 'user@example.com',
    });
    const liveSms = mock.seedInterceptedMessage({
      userId: user.id,
      connectedAccountId: smsAccount.id,
      channel: InterceptedMessageChannel.SMS,
      providerMessageId: 'sms-live',
      body: 'SMS live',
      receivedAt: new Date('2026-12-16T19:50:00.000Z'),
      expiresAt: new Date('2026-12-16T21:00:00.000Z'),
    });
    const liveMail = mock.seedInterceptedMessage({
      userId: user.id,
      connectedAccountId: mailAccount.id,
      channel: InterceptedMessageChannel.EMAIL,
      providerMessageId: 'mail-live',
      subject: 'Email live',
      body: 'Email body',
      receivedAt: new Date('2026-12-16T19:55:00.000Z'),
      expiresAt: new Date('2026-12-16T22:00:00.000Z'),
    });
    mock.seedInterceptedMessage({
      userId: user.id,
      connectedAccountId: smsAccount.id,
      providerMessageId: 'sms-expired',
      receivedAt: new Date('2026-12-16T10:00:00.000Z'),
      expiresAt: new Date('2026-12-16T19:59:59.000Z'),
    });
    mock.seedInterceptedMessage({
      userId: otherUser.id,
      connectedAccountId: smsAccount.id,
      providerMessageId: 'other-user',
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
    expect(feed.count).toBe(2);
    expect(feed.messages.map((item: { id: string }) => item.id)).toEqual([liveMail.id, liveSms.id]);
    expect(feed.messages[0].channel).toBe(InterceptedMessageChannel.EMAIL);
    expect(feed.messages[1].channel).toBe(InterceptedMessageChannel.SMS);

    const smsOnlyRes = await app.inject({
      method: 'GET',
      url: `/api/v1/messages?userId=${user.id}&channel=SMS`,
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

  it('deletes intercepted messages whose expiresAt is <= now', async () => {
    const fixedNow = new Date('2026-12-16T21:00:00.000Z');
    const mock = createMockPrisma(() => fixedNow);
    const user = mock.seedUser();
    const account = mock.seedConnectedAccount({
      userId: user.id,
      provider: ConnectedAccountProvider.TWILIO_SMS,
      externalAccountId: '+15552220000',
    });
    mock.seedInterceptedMessage({
      userId: user.id,
      connectedAccountId: account.id,
      providerMessageId: 'expired-equal',
      expiresAt: new Date('2026-12-16T21:00:00.000Z'),
    });
    mock.seedInterceptedMessage({
      userId: user.id,
      connectedAccountId: account.id,
      providerMessageId: 'expired-past',
      expiresAt: new Date('2026-12-16T20:59:59.000Z'),
    });
    const live = mock.seedInterceptedMessage({
      userId: user.id,
      connectedAccountId: account.id,
      providerMessageId: 'still-live',
      expiresAt: new Date('2026-12-16T21:00:01.000Z'),
    });

    const result = await sweepExpiredMessages(mock.prisma, fixedNow);
    expect(result.deletedCount).toBe(2);
    expect([...mock.state.interceptedMessages.keys()]).toEqual([live.id]);

    mock.seedInterceptedMessage({
      userId: user.id,
      connectedAccountId: account.id,
      providerMessageId: 'interval-expired',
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
      [...mock.state.interceptedMessages.values()].map((message) => message.providerMessageId).sort(),
    ).toEqual(['still-live']);
  });

  it('enforces optional webhook secrets when configured', async () => {
    const mock = createMockPrisma();
    const user = mock.seedUser();
    mock.seedConnectedAccount({
      userId: user.id,
      provider: ConnectedAccountProvider.GMAIL,
      externalAccountId: 'secure@example.com',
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
    expect(mock.state.interceptedMessages.size).toBe(1);
  });
});
