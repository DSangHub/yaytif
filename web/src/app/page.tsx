import { PageShell } from '@/components/page-shell';
import type { PayoutRail } from '@/lib/api';
import { withLang } from '@/lib/i18n';
import { loadMessages } from '@/lib/i18n/server';
import { ALL_MARKETS, PAYOUT_RAIL_LABELS, type MarketProfile } from '@/lib/markets';

interface HomePageProps {
  searchParams: Promise<{ lang?: string }>;
}

const ALL_RAILS: PayoutRail[] = [
  'PIX',
  'MERCADO_PAGO',
  'MPESA',
  'PAYSTACK_OPAY',
  'AIRTIME',
  'PAYPAL',
];

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const { locale, dict, dir } = await loadMessages(params);

  return (
    <PageShell dict={dict} locale={locale} dir={dir} pathname="/">
      <section className="relative overflow-hidden pb-16 pt-6 sm:pt-10">
        <div
          aria-hidden
          className="animate-drift pointer-events-none absolute -end-16 top-0 h-64 w-64 rounded-full bg-emerald-400/10 blur-3xl"
        />
        <p className="animate-rise font-display text-sm font-semibold uppercase tracking-[0.22em] text-emerald-300/90">
          {dict.brand.name}
        </p>
        <h1 className="animate-rise-delay font-display mt-4 max-w-3xl text-4xl font-semibold leading-tight tracking-tight text-white sm:text-5xl">
          {dict.home.headline}
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
          {dict.home.support}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a
            href={withLang('/alerts', locale)}
            className="rounded-md bg-emerald-400 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300"
          >
            {dict.home.ctaAlerts}
          </a>
          <a
            href={withLang('/advertisers', locale)}
            className="rounded-md border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white transition hover:border-emerald-300/40 hover:bg-white/10"
          >
            {dict.home.ctaAdvertisers}
          </a>
        </div>
        <p className="mt-6 max-w-2xl text-sm text-slate-400">{dict.home.privacyNote}</p>
      </section>

      <section className="border-t border-white/10 py-12">
        <h2 className="font-display text-2xl font-semibold text-white">
          {dict.home.marketsHeading}
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-slate-400">{dict.home.marketsSupport}</p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ALL_MARKETS.map((market: MarketProfile) => (
            <li
              key={market.countryCode}
              className="border-s-2 border-emerald-400/50 bg-white/[0.03] px-4 py-3"
            >
              <p className="font-medium text-white">{market.displayName}</p>
              <p className="mt-1 text-xs text-slate-400">
                {market.countryCode} · {market.currency}
              </p>
              <p className="mt-2 text-xs text-emerald-200/80">
                {market.rails.map((rail) => PAYOUT_RAIL_LABELS[rail]).join(' · ')}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-t border-white/10 py-12">
        <h2 className="font-display text-2xl font-semibold text-white">
          {dict.home.railsHeading}
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-slate-400">{dict.home.railsSupport}</p>
        <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-200">
          {ALL_RAILS.map((rail) => (
            <li key={rail}>{PAYOUT_RAIL_LABELS[rail]}</li>
          ))}
        </ul>
      </section>
    </PageShell>
  );
}
