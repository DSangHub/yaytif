import { PageShell } from '@/components/page-shell';
import { loadMessages } from '@/lib/i18n/server';

interface PrivacyPageProps {
  searchParams: Promise<{ lang?: string }>;
}

export default async function PrivacyPage({ searchParams }: PrivacyPageProps) {
  const params = await searchParams;
  const { locale, dict, dir } = await loadMessages(params);

  const sections = [
    {
      title: dict.privacy.onDeviceTitle,
      body: dict.privacy.onDeviceBody,
    },
    {
      title: dict.privacy.backendTitle,
      body: dict.privacy.backendBody,
    },
    {
      title: dict.privacy.neverTitle,
      body: dict.privacy.neverBody,
    },
  ];

  return (
    <PageShell dict={dict} locale={locale} dir={dir} pathname="/privacy">
      <header className="max-w-2xl">
        <h1 className="font-display text-3xl font-semibold text-white sm:text-4xl">
          {dict.privacy.title}
        </h1>
        <p className="mt-3 text-slate-300">{dict.privacy.support}</p>
      </header>

      <div className="mt-10 space-y-8">
        {sections.map((section) => (
          <section key={section.title} className="max-w-2xl">
            <h2 className="font-display text-xl font-semibold text-emerald-200">
              {section.title}
            </h2>
            <p className="mt-3 leading-relaxed text-slate-300">{section.body}</p>
          </section>
        ))}
      </div>
    </PageShell>
  );
}
