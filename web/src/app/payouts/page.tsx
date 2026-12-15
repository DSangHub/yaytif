import { PageShell } from '@/components/page-shell';
import {
  getApiClient,
  YaytifApiError,
  type PayoutRequest,
} from '@/lib/api';
import { formatDateTime, formatMoney, shortenId } from '@/lib/format';
import { withLang } from '@/lib/i18n';
import { loadMessages } from '@/lib/i18n/server';
import {
  ALL_MARKETS,
  PAYOUT_RAIL_LABELS,
} from '@/lib/markets';

export const dynamic = 'force-dynamic';

interface PayoutsPageProps {
  searchParams: Promise<{ lang?: string; userId?: string }>;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function loadPayouts(
  userId: string,
): Promise<{ payouts: PayoutRequest[]; error: string | null }> {
  try {
    const response = await getApiClient().listPayouts({
      userId,
      limit: 50,
    });
    return { payouts: response.payouts, error: null };
  } catch (error) {
    if (error instanceof YaytifApiError) {
      return { payouts: [], error: error.message };
    }
    return { payouts: [], error: 'unavailable' };
  }
}

export default async function PayoutsPage({ searchParams }: PayoutsPageProps) {
  const params = await searchParams;
  const { locale, dict, dir } = await loadMessages(params);
  const userId = params.userId?.trim() ?? '';
  const validUser = UUID_RE.test(userId);
  const result = validUser
    ? await loadPayouts(userId)
    : { payouts: [], error: null };

  return (
    <PageShell dict={dict} locale={locale} dir={dir} pathname="/payouts">
      <header className="max-w-2xl">
        <h1 className="font-display text-3xl font-semibold text-white sm:text-4xl">
          {dict.payouts.title}
        </h1>
        <p className="mt-3 text-slate-300">{dict.payouts.support}</p>
      </header>

      <section className="mt-10">
        <h2 className="font-display text-xl font-semibold text-white">
          {dict.payouts.railsHeading}
        </h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {ALL_MARKETS.map((market) => (
            <li
              key={market.countryCode}
              className="border-s-2 border-emerald-400/40 bg-white/[0.03] px-4 py-3"
            >
              <p className="font-medium text-white">
                {market.displayName}{' '}
                <span className="text-slate-500">({market.currency})</span>
              </p>
              <p className="mt-1 text-sm text-emerald-200/80">
                {market.rails.map((rail) => PAYOUT_RAIL_LABELS[rail]).join(' · ')}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <form
        method="get"
        action="/payouts"
        className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        {locale !== 'en' ? (
          <input type="hidden" name="lang" value={locale} />
        ) : null}
        <label className="flex-1 text-sm text-slate-300">
          <span className="mb-1 block text-xs uppercase tracking-wider text-slate-500">
            {dict.payouts.userIdLabel}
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
          {dict.payouts.lookup}
        </button>
      </form>

      {!userId ? (
        <p className="mt-8 text-sm text-slate-400">{dict.payouts.missingUser}</p>
      ) : null}

      {userId && !validUser ? (
        <p className="mt-8 text-sm text-amber-200">
          {dict.payouts.unavailable} (invalid user id)
        </p>
      ) : null}

      {result.error ? (
        <p className="mt-8 border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          {dict.payouts.unavailable}
          {result.error !== 'unavailable' ? ` (${result.error})` : null}
        </p>
      ) : null}

      {validUser && !result.error ? (
        <section className="mt-10">
          <h2 className="font-display text-xl font-semibold text-white">
            {dict.payouts.statusHeading}
          </h2>
          {result.payouts.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">{dict.payouts.empty}</p>
          ) : (
            <ul className="mt-4 divide-y divide-white/10 border-y border-white/10">
              {result.payouts.map((payout) => (
                <li key={payout.id} className="py-4 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium text-white">
                      {PAYOUT_RAIL_LABELS[payout.rail]} · {payout.status}
                    </p>
                    <p className="font-semibold text-emerald-300">
                      {formatMoney(payout.amount, payout.currency, locale)}
                    </p>
                  </div>
                  <p className="mt-1 text-slate-400">
                    {dict.payouts.destination}: {payout.destination}
                  </p>
                  <p className="mt-1 font-mono text-xs text-slate-500">
                    {shortenId(payout.id)} · {formatDateTime(payout.createdAt, locale)}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-sm">
            <a
              href={withLang(
                `/wallet?userId=${encodeURIComponent(userId)}`,
                locale,
              )}
              className="font-medium text-emerald-300 hover:text-emerald-200"
            >
              {dict.nav.wallet} →
            </a>
          </p>
        </section>
      ) : null}
    </PageShell>
  );
}
