import { PageShell } from '@/components/page-shell';
import { getApiClient, YaytifApiError, type WalletLedgerResponse } from '@/lib/api';
import { formatDateTime, formatMoney, shortenId } from '@/lib/format';
import { withLang } from '@/lib/i18n';
import { loadMessages } from '@/lib/i18n/server';

export const dynamic = 'force-dynamic';

interface WalletPageProps {
  searchParams: Promise<{ lang?: string; userId?: string; cursor?: string }>;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function loadLedger(
  userId: string,
  cursor?: string,
): Promise<{ data: WalletLedgerResponse | null; error: string | null }> {
  try {
    const data = await getApiClient().getWalletLedger(userId, {
      cursor,
      limit: 20,
    });
    return { data, error: null };
  } catch (error) {
    if (error instanceof YaytifApiError) {
      return { data: null, error: error.message };
    }
    return { data: null, error: 'unavailable' };
  }
}

export default async function WalletPage({ searchParams }: WalletPageProps) {
  const params = await searchParams;
  const { locale, dict, dir } = await loadMessages(params);
  const userId = params.userId?.trim() ?? '';
  const validUser = UUID_RE.test(userId);
  const result = validUser
    ? await loadLedger(userId, params.cursor)
    : { data: null, error: null };

  const action = withLang('/wallet', locale);

  return (
    <PageShell dict={dict} locale={locale} dir={dir} pathname="/wallet">
      <header className="max-w-2xl">
        <h1 className="font-display text-3xl font-semibold text-white sm:text-4xl">
          {dict.wallet.title}
        </h1>
        <p className="mt-3 text-slate-300">{dict.wallet.support}</p>
      </header>

      <form
        method="get"
        action={action.split('?')[0]}
        className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        {locale !== 'en' ? (
          <input type="hidden" name="lang" value={locale} />
        ) : null}
        <label className="flex-1 text-sm text-slate-300">
          <span className="mb-1 block text-xs uppercase tracking-wider text-slate-500">
            {dict.wallet.userIdLabel}
          </span>
          <input
            name="userId"
            defaultValue={userId}
            required
            pattern={UUID_RE.source}
            placeholder="00000000-0000-0000-0000-000000000000"
            className="w-full rounded-md border border-white/15 bg-slate-950/60 px-3 py-2 font-mono text-sm text-white outline-none ring-emerald-400/40 placeholder:text-slate-600 focus:ring-2"
          />
        </label>
        <button
          type="submit"
          className="rounded-md bg-emerald-400 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300"
        >
          {dict.wallet.lookup}
        </button>
      </form>

      {!userId ? (
        <p className="mt-8 text-sm text-slate-400">{dict.wallet.missingUser}</p>
      ) : null}

      {userId && !validUser ? (
        <p className="mt-8 text-sm text-amber-200">
          {dict.wallet.unavailable} (invalid user id)
        </p>
      ) : null}

      {result.error ? (
        <p className="mt-8 border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          {dict.wallet.unavailable}
          {result.error !== 'unavailable' ? ` (${result.error})` : null}
        </p>
      ) : null}

      {result.data ? (
        <section className="mt-10 space-y-8">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="border-s-2 border-emerald-400/60 bg-white/[0.03] px-4 py-4">
              <p className="text-xs uppercase tracking-wider text-slate-500">
                {dict.wallet.balance}
              </p>
              <p className="mt-2 font-display text-2xl font-semibold text-white">
                {formatMoney(
                  result.data.wallet.walletBalance,
                  result.data.wallet.currency,
                  locale,
                )}
              </p>
            </div>
            <div className="border-s-2 border-teal-300/50 bg-white/[0.03] px-4 py-4">
              <p className="text-xs uppercase tracking-wider text-slate-500">
                {dict.wallet.dailyEarned}
              </p>
              <p className="mt-2 font-display text-2xl font-semibold text-white">
                {formatMoney(
                  result.data.wallet.dailyTimeEarned,
                  result.data.wallet.currency,
                  locale,
                )}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                reset {formatDateTime(result.data.wallet.dailyCapResetAt, locale)}
              </p>
            </div>
          </div>

          <div>
            <h2 className="font-display text-xl font-semibold text-white">
              {dict.wallet.ledgerHeading}
            </h2>
            {result.data.entries.length === 0 ? (
              <p className="mt-4 text-sm text-slate-400">{dict.wallet.emptyLedger}</p>
            ) : (
              <ul className="mt-4 divide-y divide-white/10 border-y border-white/10">
                {result.data.entries.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-baseline justify-between gap-2 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-100">{entry.type}</p>
                      <p className="mt-1 font-mono text-xs text-slate-500">
                        {shortenId(entry.id)}
                        {entry.referenceId
                          ? ` · ref ${shortenId(entry.referenceId)}`
                          : null}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatDateTime(entry.createdAt, locale)}
                      </p>
                    </div>
                    <p
                      className={
                        entry.amount.startsWith('-')
                          ? 'font-semibold text-rose-300'
                          : 'font-semibold text-emerald-300'
                      }
                    >
                      {formatMoney(entry.amount, entry.currency, locale)}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            {result.data.pagination.hasMore && result.data.pagination.nextCursor ? (
              <p className="mt-4">
                <a
                  href={withLang(
                    `/wallet?userId=${encodeURIComponent(userId)}&cursor=${encodeURIComponent(result.data.pagination.nextCursor)}`,
                    locale,
                  )}
                  className="text-sm font-medium text-emerald-300 hover:text-emerald-200"
                >
                  Next page →
                </a>
              </p>
            ) : null}
          </div>
        </section>
      ) : null}
    </PageShell>
  );
}
