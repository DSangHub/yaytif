import { PageShell } from '@/components/page-shell';
import { getApiClient, YaytifApiError, type SponsoredAlert } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { withLang } from '@/lib/i18n';
import { loadMessages } from '@/lib/i18n/server';
import { ALL_MARKETS, isSupportedCountry, marketForCountry } from '@/lib/markets';

export const dynamic = 'force-dynamic';

interface AlertsPageProps {
  searchParams: Promise<{ lang?: string; country?: string }>;
}

async function loadAlerts(countryCode: string): Promise<{
  alerts: SponsoredAlert[];
  error: string | null;
}> {
  try {
    const response = await getApiClient().listAlerts({
      countryCode,
      limit: 50,
    });
    return { alerts: response.alerts, error: null };
  } catch (error) {
    if (error instanceof YaytifApiError) {
      return { alerts: [], error: error.message };
    }
    return { alerts: [], error: 'unavailable' };
  }
}

export default async function AlertsPage({ searchParams }: AlertsPageProps) {
  const params = await searchParams;
  const { locale, dict, dir } = await loadMessages(params);
  const requested = (params.country ?? 'BR').toUpperCase();
  const countryCode = isSupportedCountry(requested) ? requested : 'BR';
  const market = marketForCountry(countryCode);
  const { alerts, error } = await loadAlerts(countryCode);

  return (
    <PageShell dict={dict} locale={locale} dir={dir} pathname="/alerts">
      <header className="max-w-2xl">
        <h1 className="font-display text-3xl font-semibold text-white sm:text-4xl">
          {dict.alerts.title}
        </h1>
        <p className="mt-3 text-slate-300">{dict.alerts.support}</p>
      </header>

      <div className="mt-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          {dict.alerts.countryLabel}
        </p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {ALL_MARKETS.map((item) => {
            const href = withLang(
              `/alerts?country=${item.countryCode}`,
              locale,
            );
            const active = item.countryCode === countryCode;
            return (
              <li key={item.countryCode}>
                <a
                  href={href}
                  className={
                    active
                      ? 'inline-block rounded-md bg-emerald-400 px-3 py-1.5 text-sm font-medium text-slate-950'
                      : 'inline-block rounded-md border border-white/10 bg-white/[0.03] px-3 py-1.5 text-sm text-slate-300 transition hover:border-emerald-300/40 hover:text-white'
                  }
                >
                  {item.displayName}
                </a>
              </li>
            );
          })}
        </ul>
      </div>

      <p className="mt-6 text-sm text-slate-400">
        {market.displayName} · {market.currency}
      </p>

      {error ? (
        <p className="mt-8 border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          {dict.alerts.unavailable}
          {error !== 'unavailable' ? ` (${error})` : null}
        </p>
      ) : null}

      {!error && alerts.length === 0 ? (
        <p className="mt-8 text-slate-400">{dict.alerts.empty}</p>
      ) : null}

      <ul className="mt-8 space-y-4">
        {alerts.map((alert) => (
          <li
            key={alert.id}
            className="border-s-4 bg-white/[0.03] px-4 py-4"
            style={{ borderColor: alert.priorityColor || '#34d399' }}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-white">
                {alert.title}
              </h2>
              <p className="text-sm text-emerald-300">
                {dict.alerts.payoutPerMinute}:{' '}
                {formatMoney(alert.payoutPerMinute, market.currency, locale)}
              </p>
            </div>
            <p className="mt-1 text-sm text-slate-400">{alert.advertiserName}</p>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">{alert.body}</p>
            <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-400">
              <div>
                <dt className="inline text-slate-500">{dict.alerts.category}: </dt>
                <dd className="inline text-slate-200">{alert.category}</dd>
              </div>
              <div>
                <dt className="inline text-slate-500">{dict.alerts.activeBudget}: </dt>
                <dd className="inline text-slate-200">
                  {formatMoney(alert.budgetRemaining, market.currency, locale)}
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </PageShell>
  );
}
