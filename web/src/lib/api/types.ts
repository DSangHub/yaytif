/**
 * Types aligned with backend `/api/v1` serializers.
 *
 * PRIVACY INVARIANT (.cursorrules):
 * These contracts cover profiles, interests, sponsored alerts, attention sessions,
 * affiliate postbacks, and wallet/payout ledgers only. Personal intercepted
 * notification titles, bodies, and sender names must never appear here.
 */

export type LedgerEntryType =
  | 'ATTENTION_TIME'
  | 'AFFILIATE_CASHBACK'
  | 'PAYOUT_WITHDRAWAL'
  | 'REFUND';

export type PayoutRail =
  | 'PIX'
  | 'MERCADO_PAGO'
  | 'MPESA'
  | 'PAYSTACK_OPAY'
  | 'AIRTIME'
  | 'PAYPAL';

export type PayoutStatus = 'PENDING' | 'PROCESSING' | 'PAID' | 'FAILED';

export interface UserProfile {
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

export interface RegisterUserRequest {
  phoneHash: string;
  countryCode?: string;
  locale?: string;
  currency?: string;
  interests?: string[];
}

export interface UpdateInterestsRequest {
  interests: string[];
  locale?: string;
  countryCode?: string;
  currency?: string;
}

export interface SponsoredAlert {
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

export interface AlertsResponse {
  countryCode: string;
  alerts: SponsoredAlert[];
  count: number;
}

export interface ListAlertsParams {
  countryCode?: string;
  userId?: string;
  category?: string;
  limit?: number;
}

export interface LedgerEntry {
  id: string;
  userId: string;
  type: LedgerEntryType;
  amount: string;
  currency: string;
  referenceId: string | null;
  createdAt: string;
}

export interface WalletSummary {
  userId: string;
  walletBalance: string;
  dailyTimeEarned: string;
  dailyCapResetAt: string;
  currency: string;
}

export interface WalletLedgerResponse {
  wallet: WalletSummary;
  entries: LedgerEntry[];
  pagination: {
    limit: number;
    hasMore: boolean;
    nextCursor: string | null;
  };
}

export interface CreatePayoutRequest {
  userId: string;
  rail: PayoutRail;
  destination: string;
  amount: string;
}

export interface PayoutRequest {
  id: string;
  userId: string;
  rail: PayoutRail;
  destination: string;
  amount: string;
  currency: string;
  status: PayoutStatus;
  externalTxId: string | null;
  createdAt: string;
}

export interface CreatePayoutResponse {
  payout: PayoutRequest;
  ledgerEntryId: string;
  walletBalance: string;
}

export interface PayoutListResponse {
  payouts: PayoutRequest[];
  count: number;
}

export interface StartSessionRequest {
  userId: string;
  alertId: string;
}

export interface StartSessionResponse {
  sessionId: string;
  clickId: string;
  resolvedAffiliateUrl: string;
}

export interface SessionHeartbeatRequest {
  activeSecondsDelta: number;
}

export interface SessionHeartbeatResponse {
  sessionId: string;
  activeSeconds: number;
  activeSecondsDelta: number;
  creditedDelta: string;
  sessionCreditedTotal: string;
  walletBalance: string;
  dailyTimeEarned: string;
  dailyCap: string;
  dailyCapResetAt: string;
  dailyCapReached: boolean;
  alertBudgetRemaining: string;
  alertActive: boolean;
  ledgerEntryId: string | null;
}

export interface AffiliatePostbackRequest {
  clickId: string;
  commissionAmount: string;
  currency: string;
  externalRef?: string;
}

export interface AffiliatePostbackResponse {
  status: 'credited' | 'already_processed';
  idempotent: boolean;
  sessionId: string;
  clickId: string;
  cashbackAmount: string;
  currency: string;
  walletBalance: string;
  ledgerEntryId: string | null;
}

export interface ApiErrorBody {
  error?: {
    message?: string;
    code?: string;
  };
  message?: string;
}

export class YaytifApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  readonly body: unknown;

  constructor(status: number, message: string, code?: string, body?: unknown) {
    super(message);
    this.name = 'YaytifApiError';
    this.status = status;
    this.code = code;
    this.body = body;
  }
}
