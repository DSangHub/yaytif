import {
  type AffiliatePostbackRequest,
  type AffiliatePostbackResponse,
  type AlertsResponse,
  type ApiErrorBody,
  type CreatePayoutRequest,
  type CreatePayoutResponse,
  type ListAlertsParams,
  type PayoutListResponse,
  type PayoutStatus,
  type RegisterUserRequest,
  type SessionHeartbeatRequest,
  type SessionHeartbeatResponse,
  type StartSessionRequest,
  type StartSessionResponse,
  type UpdateInterestsRequest,
  type UserProfile,
  type WalletLedgerResponse,
  YaytifApiError,
} from './types';

function resolveApiBaseUrl(explicit?: string): string {
  const fromEnv =
    explicit ??
    process.env.API_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    'http://localhost:3001';

  return fromEnv.replace(/\/+$/, '');
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value));
    }
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

async function parseError(response: Response): Promise<YaytifApiError> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }

  const typed = body as ApiErrorBody | undefined;
  const message =
    typed?.error?.message ??
    typed?.message ??
    `Request failed with status ${response.status}`;
  const code = typed?.error?.code;

  return new YaytifApiError(response.status, message, code, body);
}

export interface YaytifApiClientOptions {
  /** Override API origin. Defaults to API_URL / NEXT_PUBLIC_API_URL. */
  baseUrl?: string;
  /** Optional fetch implementation (tests / edge). */
  fetchImpl?: typeof fetch;
  /** Default request timeout in milliseconds. */
  timeoutMs?: number;
}

/**
 * Typed client for Yaytif backend `/api/v1`.
 *
 * Intentionally omits any notification-vault surface — personal intercepted
 * notification content stays on-device only.
 */
export class YaytifApiClient {
  readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: YaytifApiClientOptions = {}) {
    this.baseUrl = resolveApiBaseUrl(options.baseUrl);
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 12_000;
  }

  private url(path: string): string {
    return `${this.baseUrl}/api/v1${path}`;
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(this.url(path), {
        ...init,
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...init.headers,
        },
        cache: 'no-store',
      });

      if (!response.ok) {
        throw await parseError(response);
      }

      if (response.status === 204) {
        return undefined as T;
      }

      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof YaytifApiError) {
        throw error;
      }
      if (error instanceof Error && error.name === 'AbortError') {
        throw new YaytifApiError(408, 'API request timed out', 'REQUEST_TIMEOUT');
      }
      throw new YaytifApiError(
        0,
        error instanceof Error ? error.message : 'Network request failed',
        'NETWORK_ERROR',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  registerUser(body: RegisterUserRequest): Promise<UserProfile> {
    return this.request<UserProfile>('/users/register', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  getUser(userId: string): Promise<UserProfile> {
    return this.request<UserProfile>(`/users/${encodeURIComponent(userId)}`);
  }

  updateUserInterests(
    userId: string,
    body: UpdateInterestsRequest,
  ): Promise<UserProfile> {
    return this.request<UserProfile>(
      `/users/${encodeURIComponent(userId)}/interests`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      },
    );
  }

  listAlerts(params: ListAlertsParams): Promise<AlertsResponse> {
    if (!params.countryCode && !params.userId) {
      throw new YaytifApiError(
        400,
        'Either countryCode or userId must be provided',
        'VALIDATION_ERROR',
      );
    }

    return this.request<AlertsResponse>(
      `/alerts${buildQuery({
        countryCode: params.countryCode,
        userId: params.userId,
        category: params.category,
        limit: params.limit,
      })}`,
    );
  }

  getWalletLedger(
    userId: string,
    options: { cursor?: string; limit?: number } = {},
  ): Promise<WalletLedgerResponse> {
    return this.request<WalletLedgerResponse>(
      `/wallet/${encodeURIComponent(userId)}/ledger${buildQuery({
        cursor: options.cursor,
        limit: options.limit,
      })}`,
    );
  }

  createPayout(body: CreatePayoutRequest): Promise<CreatePayoutResponse> {
    return this.request<CreatePayoutResponse>('/payouts', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  listPayouts(options: {
    userId: string;
    status?: PayoutStatus;
    limit?: number;
  }): Promise<PayoutListResponse> {
    return this.request<PayoutListResponse>(
      `/payouts${buildQuery({
        userId: options.userId,
        status: options.status,
        limit: options.limit,
      })}`,
    );
  }

  startSession(body: StartSessionRequest): Promise<StartSessionResponse> {
    return this.request<StartSessionResponse>('/sessions/start', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  sendSessionHeartbeat(
    sessionId: string,
    body: SessionHeartbeatRequest,
  ): Promise<SessionHeartbeatResponse> {
    return this.request<SessionHeartbeatResponse>(
      `/sessions/${encodeURIComponent(sessionId)}/heartbeat`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  }

  /**
   * Partner postback endpoint. Requires `x-postback-secret` when the backend
   * has POSTBACK_SECRET configured. Not used by the public web UI.
   */
  submitAffiliatePostback(
    body: AffiliatePostbackRequest,
    postbackSecret?: string,
  ): Promise<AffiliatePostbackResponse> {
    return this.request<AffiliatePostbackResponse>('/postbacks/affiliate', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: postbackSecret
        ? { 'x-postback-secret': postbackSecret }
        : undefined,
    });
  }
}

let defaultClient: YaytifApiClient | undefined;

export function getApiClient(): YaytifApiClient {
  if (!defaultClient) {
    defaultClient = new YaytifApiClient();
  }
  return defaultClient;
}

export function getApiBaseUrl(): string {
  return resolveApiBaseUrl();
}
