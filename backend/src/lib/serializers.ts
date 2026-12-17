import type {
  ConnectedAccount,
  InterceptedMessage,
  LedgerEntry,
  PayoutRequest,
  SponsoredAlert,
  UrgencyRule,
  User,
} from '@prisma/client';
import { formatDecimal4, formatDecimal6 } from './decimal.js';

export interface SerializedUserProfile {
  id: string;
  countryCode: string;
  locale: string;
  currency: string;
  interests: string[];
  walletBalance: string;
  dailyTimeEarned: string;
  dailyCapResetAt: string;
  createdAt: string;
}

export interface SerializedSponsoredAlert {
  id: string;
  advertiserName: string;
  title: string;
  body: string;
  category: string;
  countryCodes: string[];
  priorityColor: string;
  payoutPerMinute: string;
  commissionShare: string;
  budgetRemaining: string;
  active: boolean;
  createdAt: string;
}

export interface SerializedLedgerEntry {
  id: string;
  userId: string;
  type: LedgerEntry['type'];
  amount: string;
  currency: string;
  referenceId: string | null;
  createdAt: string;
}

export interface SerializedPayoutRequest {
  id: string;
  userId: string;
  rail: PayoutRequest['rail'];
  destination: string;
  amount: string;
  currency: string;
  status: PayoutRequest['status'];
  externalTxId: string | null;
  createdAt: string;
}

export function serializeUserProfile(user: User): SerializedUserProfile {
  return {
    id: user.id,
    countryCode: user.countryCode,
    locale: user.locale,
    currency: user.currency,
    interests: user.interests,
    walletBalance: formatDecimal6(user.walletBalance),
    dailyTimeEarned: formatDecimal6(user.dailyTimeEarned),
    dailyCapResetAt: user.dailyCapResetAt.toISOString(),
    createdAt: user.createdAt.toISOString(),
  };
}

export function serializeSponsoredAlert(alert: SponsoredAlert): SerializedSponsoredAlert {
  return {
    id: alert.id,
    advertiserName: alert.advertiserName,
    title: alert.title,
    body: alert.body,
    category: alert.category,
    countryCodes: alert.countryCodes,
    priorityColor: alert.priorityColor,
    payoutPerMinute: formatDecimal6(alert.payoutPerMinute),
    commissionShare: formatDecimal4(alert.commissionShare),
    budgetRemaining: formatDecimal6(alert.budgetRemaining),
    active: alert.active,
    createdAt: alert.createdAt.toISOString(),
  };
}

export function serializeLedgerEntry(entry: LedgerEntry): SerializedLedgerEntry {
  return {
    id: entry.id,
    userId: entry.userId,
    type: entry.type,
    amount: formatDecimal6(entry.amount),
    currency: entry.currency,
    referenceId: entry.referenceId,
    createdAt: entry.createdAt.toISOString(),
  };
}

export interface SerializedConnectedAccount {
  id: string;
  userId: string;
  provider: ConnectedAccount['provider'];
  externalAccountId: string;
  active: boolean;
  createdAt: string;
}

export interface SerializedUrgencyRule {
  id: string;
  userId: string;
  name: string;
  matchField: UrgencyRule['matchField'];
  matchValue: string;
  color: string;
  priority: number;
  ttlSeconds: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SerializedInterceptedMessage {
  id: string;
  userId: string;
  connectedAccountId: string;
  urgencyRuleId: string | null;
  channel: InterceptedMessage['channel'];
  providerMessageId: string;
  sender: string;
  subject: string | null;
  body: string;
  urgencyColor: string;
  receivedAt: string;
  expiresAt: string;
  createdAt: string;
}

export function serializePayoutRequest(payout: PayoutRequest): SerializedPayoutRequest {
  return {
    id: payout.id,
    userId: payout.userId,
    rail: payout.rail,
    destination: payout.destination,
    amount: formatDecimal6(payout.amount),
    currency: payout.currency,
    status: payout.status,
    externalTxId: payout.externalTxId,
    createdAt: payout.createdAt.toISOString(),
  };
}

export function serializeConnectedAccount(account: ConnectedAccount): SerializedConnectedAccount {
  return {
    id: account.id,
    userId: account.userId,
    provider: account.provider,
    externalAccountId: account.externalAccountId,
    active: account.active,
    createdAt: account.createdAt.toISOString(),
  };
}

export function serializeUrgencyRule(rule: UrgencyRule): SerializedUrgencyRule {
  return {
    id: rule.id,
    userId: rule.userId,
    name: rule.name,
    matchField: rule.matchField,
    matchValue: rule.matchValue,
    color: rule.color,
    priority: rule.priority,
    ttlSeconds: rule.ttlSeconds,
    active: rule.active,
    createdAt: rule.createdAt.toISOString(),
    updatedAt: rule.updatedAt.toISOString(),
  };
}

export function serializeInterceptedMessage(
  message: InterceptedMessage,
): SerializedInterceptedMessage {
  return {
    id: message.id,
    userId: message.userId,
    connectedAccountId: message.connectedAccountId,
    urgencyRuleId: message.urgencyRuleId,
    channel: message.channel,
    providerMessageId: message.providerMessageId,
    sender: message.sender,
    subject: message.subject,
    body: message.body,
    urgencyColor: message.urgencyColor,
    receivedAt: message.receivedAt.toISOString(),
    expiresAt: message.expiresAt.toISOString(),
    createdAt: message.createdAt.toISOString(),
  };
}
