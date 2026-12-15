import type { Dictionary } from '../types';

export const sw: Dictionary = {
  meta: {
    title: 'Yaytif — Zawadi za umakini na malipo ya ndani',
    description:
      'Arifa zinazofadhiliwa zenye faragha na njia za malipo za ndani katika LATAM, Afrika, na masoko ya kimataifa.',
  },
  nav: {
    home: 'Nyumbani',
    alerts: 'Arifa',
    wallet: 'Pochi',
    payouts: 'Malipo',
    advertisers: 'Watangazaji',
    privacy: 'Faragha',
  },
  brand: {
    name: 'Yaytif',
    tagline: 'Pata malipo kwa umakini. Weka arifa kibinafsi.',
  },
  home: {
    headline: 'Lipwa kwa umakini — bila kupakia kikasha chako.',
    support:
      'Arifa zinazofadhiliwa hulipa muda wa umakini uliothibitishwa. Arifa binafsi hubaki kwenye simu. Toa fedha kupitia njia za ndani Afrika na LATAM.',
    ctaAlerts: 'Tazama arifa',
    ctaAdvertisers: 'Tangaza',
    privacyNote:
      'Arifa zilizonaswa hazitoki kwenye kifaa. Wavuti huwasiliana tu na API za wasifu, arifa, pochi, na malipo.',
    marketsHeading: 'Masoko makuu',
    marketsSupport:
      'Brazil, Colombia, Argentina, Chile, Nigeria, Kenya, Ghana, Afrika Kusini — pamoja na PayPal duniani.',
    railsHeading: 'Njia za malipo za ndani',
    railsSupport: 'PIX, Mercado Pago, M-Pesa, Paystack/OPay, airtime, na PayPal.',
  },
  alerts: {
    title: 'Arifa zinazofadhiliwa',
    support: 'Kampeni zinazofanya kazi kwa soko lako. Malipo ya umakini yanaingia kwenye ledger ya pochi.',
    countryLabel: 'Soko',
    empty: 'Hakuna arifa zinazofanya kazi kwa soko hili sasa.',
    unavailable: 'Imeshindikana kufikia API ya arifa. Angalia NEXT_PUBLIC_API_URL.',
    payoutPerMinute: 'Kwa dakika',
    category: 'Kategoria',
    activeBudget: 'Bajeti iliyobaki',
  },
  wallet: {
    title: 'Ledger ya pochi',
    support: 'Angalia mapato ya umakini, cashback ya washirika, na uondoaji kwa kitambulisho cha mtumiaji.',
    userIdLabel: 'Kitambulisho cha mtumiaji',
    lookup: 'Tazama ledger',
    balance: 'Salio',
    dailyEarned: 'Kilichopatikana leo',
    ledgerHeading: 'Ingizo za hivi karibuni',
    emptyLedger: 'Bado hakuna ingizo.',
    missingUser: 'Weka UUID ya mtumiaji ili kupakia salio na historia.',
    unavailable: 'Imeshindikana kupakia pochi ya mtumiaji huyu.',
  },
  payouts: {
    title: 'Malipo',
    support: 'Njia za kikanda hutekeleza uondoaji kutoka kwa ledger ya kuingiza mara mbili.',
    userIdLabel: 'Kitambulisho cha mtumiaji',
    lookup: 'Tazama malipo',
    railsHeading: 'Njia zinazotumika',
    statusHeading: 'Maombi ya hivi karibuni',
    empty: 'Hakuna maombi ya malipo kwa mtumiaji huyu.',
    missingUser: 'Weka UUID ya mtumiaji ili kuorodhesha malipo.',
    unavailable: 'Imeshindikana kupakia malipo ya mtumiaji huyu.',
    amount: 'Kiasi',
    destination: 'Lengwa',
    status: 'Hali',
    rail: 'Njia',
  },
  advertisers: {
    title: 'Fikia umakini, si vikasha',
    support:
      'Nunua dakika za umakini zilizothibitishwa kwa bajeti, maslahi, na ufuatiliaji wa washirika — bila kupokea maudhui ya arifa binafsi.',
    pointAttention: 'Lipa tu kwa heartbeats za umakini zilizothibitishwa kwenye Android.',
    pointAffiliate: 'Fuatilia ubadilishaji kwa click IDs na postbacks salama kwenye ledger.',
    pointMarkets: 'Lenga masoko ya LATAM na Afrika kwa sarafu na njia za ndani.',
    cta: 'Tazama arifa hai',
  },
  privacy: {
    title: 'Faragha kwenye kifaa',
    support: 'Yaytif hutenganisha vault ya arifa ya ndani na API za wingu.',
    onDeviceTitle: 'Inabaki kwenye simu',
    onDeviceBody:
      'Vichwa, miili, na watumaji wa arifa zilizonaswa huishi tu kwenye hifadhidata ya Room ya Android.',
    backendTitle: 'Backend huhifadhi nini',
    backendBody:
      'Wasifu, maslahi, kampeni zinazofadhiliwa, heartbeats za umakini, ufuatiliaji wa washirika, na ledger ya malipo.',
    neverTitle: 'Kisichowahi kwenda wingu',
    neverBody:
      'Hakuna API inayokubali, kurekodi, au kuhifadhi vichwa, miili, au watumaji wa arifa za wahusika wengine.',
  },
  common: {
    loading: 'Inapakia…',
    language: 'Lugha',
    apiBase: 'API',
  },
};
