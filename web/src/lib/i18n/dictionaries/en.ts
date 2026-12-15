import type { Dictionary } from '../types';

export const en: Dictionary = {
  meta: {
    title: 'Yaytif — Attention Rewards & Local Payouts',
    description:
      'Privacy-first sponsored alert rewards with local payout rails across LATAM, Africa, and global markets.',
  },
  nav: {
    home: 'Home',
    alerts: 'Alerts',
    wallet: 'Wallet',
    payouts: 'Payouts',
    advertisers: 'Advertisers',
    privacy: 'Privacy',
  },
  brand: {
    name: 'Yaytif',
    tagline: 'Earn for attention. Keep notifications private.',
  },
  home: {
    headline: 'Get paid for attention — without uploading your inbox.',
    support:
      'Sponsored alerts reward verified attention time. Personal notifications stay on your phone. Cash out on local rails across LATAM and Africa.',
    ctaAlerts: 'Browse alerts',
    ctaAdvertisers: 'Advertise',
    privacyNote:
      'Personal intercepted notifications never leave the device. The web app only talks to profile, alert, wallet, and payout APIs.',
    marketsHeading: 'Primary markets',
    marketsSupport: 'Brazil, Colombia, Argentina, Chile, Nigeria, Kenya, Ghana, South Africa — plus global PayPal.',
    railsHeading: 'Local payout rails',
    railsSupport: 'PIX, Mercado Pago, M-Pesa, Paystack/OPay, airtime, and PayPal.',
  },
  alerts: {
    title: 'Sponsored alerts',
    support: 'Active campaigns ranked for your market. Attention payouts settle through the wallet ledger.',
    countryLabel: 'Market',
    empty: 'No active alerts for this market right now.',
    unavailable: 'Could not reach the alerts API. Check NEXT_PUBLIC_API_URL and try again.',
    payoutPerMinute: 'Per minute',
    category: 'Category',
    activeBudget: 'Budget left',
  },
  wallet: {
    title: 'Wallet ledger',
    support: 'Look up verified attention earnings, affiliate cashback, and withdrawals by user id.',
    userIdLabel: 'User ID',
    lookup: 'View ledger',
    balance: 'Balance',
    dailyEarned: 'Earned today',
    ledgerHeading: 'Recent entries',
    emptyLedger: 'No ledger entries yet.',
    missingUser: 'Enter a user UUID to load wallet balance and ledger history.',
    unavailable: 'Could not load wallet data for this user.',
  },
  payouts: {
    title: 'Payouts',
    support: 'Region-aware rails settle withdrawals from the double-entry wallet ledger.',
    userIdLabel: 'User ID',
    lookup: 'View payouts',
    railsHeading: 'Supported rails',
    statusHeading: 'Recent requests',
    empty: 'No payout requests for this user.',
    missingUser: 'Enter a user UUID to list payout requests.',
    unavailable: 'Could not load payouts for this user.',
    amount: 'Amount',
    destination: 'Destination',
    status: 'Status',
    rail: 'Rail',
  },
  advertisers: {
    title: 'Reach attention, not inboxes',
    support:
      'Buy verified attention minutes with budget caps, interest targeting, and affiliate cashback attribution — without ever receiving personal notification content.',
    pointAttention: 'Pay only for verified attention-time heartbeats from the Android client.',
    pointAffiliate: 'Track conversions with click IDs and secure postbacks into the ledger.',
    pointMarkets: 'Target LATAM and Africa markets with local currencies and payout rails.',
    cta: 'Browse live alerts',
  },
  privacy: {
    title: 'On-device privacy by design',
    support: 'Yaytif separates personal notification vaults from cloud APIs.',
    onDeviceTitle: 'Stays on the phone',
    onDeviceBody:
      'Intercepted notification titles, bodies, and sender names live only in the local Room database on Android.',
    backendTitle: 'What the backend stores',
    backendBody:
      'Profiles, interest tags, sponsored alert campaigns, verified attention heartbeats, affiliate attribution, and wallet ledger payouts.',
    neverTitle: 'What never goes to the cloud',
    neverBody:
      'No API accepts, logs, or stores third-party notification titles, bodies, or sender names. This web surface does not invent those endpoints.',
  },
  common: {
    loading: 'Loading…',
    language: 'Language',
    apiBase: 'API',
  },
};
