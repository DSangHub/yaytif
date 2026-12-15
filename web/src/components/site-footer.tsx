import { getApiBaseUrl } from '@/lib/api';
import type { Dictionary } from '@/lib/i18n';

interface SiteFooterProps {
  dict: Dictionary;
}

export function SiteFooter({ dict }: SiteFooterProps) {
  return (
    <footer className="mt-auto border-t border-white/10">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-8 text-sm text-slate-400 sm:px-6 sm:flex-row sm:items-center sm:justify-between">
        <p>
          <span className="font-display text-emerald-300">{dict.brand.name}</span>
          {' — '}
          {dict.brand.tagline}
        </p>
        <p className="font-mono text-xs text-slate-500">
          {dict.common.apiBase}: {getApiBaseUrl()}/api/v1
        </p>
      </div>
    </footer>
  );
}
