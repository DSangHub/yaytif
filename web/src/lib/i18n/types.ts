export type LocaleCode = 'en' | 'pt-BR' | 'es' | 'fr' | 'sw' | 'ar';

export interface Dictionary {
  meta: {
    title: string;
    description: string;
  };
  nav: {
    home: string;
    alerts: string;
    wallet: string;
    payouts: string;
    advertisers: string;
    privacy: string;
  };
  brand: {
    name: string;
    tagline: string;
  };
  home: {
    headline: string;
    support: string;
    ctaAlerts: string;
    ctaAdvertisers: string;
    privacyNote: string;
    marketsHeading: string;
    marketsSupport: string;
    railsHeading: string;
    railsSupport: string;
  };
  alerts: {
    title: string;
    support: string;
    countryLabel: string;
    empty: string;
    unavailable: string;
    payoutPerMinute: string;
    category: string;
    activeBudget: string;
  };
  wallet: {
    title: string;
    support: string;
    userIdLabel: string;
    lookup: string;
    balance: string;
    dailyEarned: string;
    ledgerHeading: string;
    emptyLedger: string;
    missingUser: string;
    unavailable: string;
  };
  payouts: {
    title: string;
    support: string;
    userIdLabel: string;
    lookup: string;
    railsHeading: string;
    statusHeading: string;
    empty: string;
    missingUser: string;
    unavailable: string;
    amount: string;
    destination: string;
    status: string;
    rail: string;
  };
  advertisers: {
    title: string;
    support: string;
    pointAttention: string;
    pointAffiliate: string;
    pointMarkets: string;
    cta: string;
  };
  privacy: {
    title: string;
    support: string;
    onDeviceTitle: string;
    onDeviceBody: string;
    backendTitle: string;
    backendBody: string;
    neverTitle: string;
    neverBody: string;
  };
  common: {
    loading: string;
    language: string;
    apiBase: string;
  };
}
