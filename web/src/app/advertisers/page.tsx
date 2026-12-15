import { PageShell } from '@/components/page-shell';
import { withLang } from '@/lib/i18n';
import { loadMessages } from '@/lib/i18n/server';

interface AdvertisersPageProps {
  searchParams: Promise<{ lang?: string }>;
}

export default async function AdvertisersPage({
  searchParams,
}: AdvertisersPageProps) {
  const params = await searchParams;
  const { locale, dict, dir } = await loadMessages(params);

  const points = [
    dict.advertisers.pointAttention,
    dict.advertisers.pointAffiliate,
    dict.advertisers.pointMarkets,
  ];

  return (
    <PageShell dict={dict} locale={locale} dir={dir} pathname="/advertisers">
      <section className="max-w-3xl">
        <p className="font-display text-sm font-semibold uppercase tracking-[0.2em] text-emerald-300/90">
          {dict.brand.name}
        </p>
        <h1 className="font-display mt-3 text-3xl font-semibold text-white sm:text-4xl">
          {dict.advertisers.title}
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-300">
          {dict.advertisers.support}
        </p>

        <ol className="mt-10 space-y-5">
          {points.map((point, index) => (
            <li key={point} className="flex gap-4">
              <span className="font-display text-emerald-300">{index + 1}</span>
              <p className="text-slate-200">{point}</p>
            </li>
          ))}
        </ol>

        <a
          href={withLang('/alerts', locale)}
          className="mt-10 inline-block rounded-md bg-emerald-400 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300"
        >
          {dict.advertisers.cta}
        </a>
      </section>
    </PageShell>
  );
}
