export function formatMoney(amount: string, currency: string, locale = 'en'): string {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) {
    return `${amount} ${currency}`;
  }

  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 6,
    }).format(numeric);
  } catch {
    return `${amount} ${currency}`;
  }
}

export function formatDateTime(iso: string, locale = 'en'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }

  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export function shortenId(id: string, keep = 8): string {
  if (id.length <= keep * 2 + 1) {
    return id;
  }
  return `${id.slice(0, keep)}…${id.slice(-keep)}`;
}
