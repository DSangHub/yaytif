import type { Dictionary } from '../types';

export const fr: Dictionary = {
  meta: {
    title: 'Yaytif — Récompenses d’attention et paiements locaux',
    description:
      'Alertes sponsorisées respectueuses de la vie privée avec rails de paiement locaux en Amérique latine, en Afrique et à l’échelle mondiale.',
  },
  nav: {
    home: 'Accueil',
    alerts: 'Alertes',
    wallet: 'Portefeuille',
    payouts: 'Paiements',
    advertisers: 'Annonceurs',
    privacy: 'Confidentialité',
  },
  brand: {
    name: 'Yaytif',
    tagline: 'Gagnez pour votre attention. Gardez les notifications privées.',
  },
  home: {
    headline: 'Soyez payé pour votre attention — sans envoyer votre boîte de réception.',
    support:
      'Les alertes sponsorisées récompensent un temps d’attention vérifié. Les notifications personnelles restent sur le téléphone. Encaissez via des rails locaux en Amérique latine et en Afrique.',
    ctaAlerts: 'Voir les alertes',
    ctaAdvertisers: 'Annoncer',
    privacyNote:
      'Les notifications interceptées ne quittent jamais l’appareil. Le web n’appelle que les API profil, alertes, portefeuille et paiements.',
    marketsHeading: 'Marchés principaux',
    marketsSupport:
      'Brésil, Colombie, Argentine, Chili, Nigeria, Kenya, Ghana, Afrique du Sud — plus PayPal mondial.',
    railsHeading: 'Rails de paiement locaux',
    railsSupport: 'PIX, Mercado Pago, M-Pesa, Paystack/OPay, crédit téléphonique et PayPal.',
  },
  alerts: {
    title: 'Alertes sponsorisées',
    support:
      'Campagnes actives pour votre marché. Les gains d’attention alimentent le grand livre du portefeuille.',
    countryLabel: 'Marché',
    empty: 'Aucune alerte active pour ce marché pour le moment.',
    unavailable: 'Impossible d’atteindre l’API des alertes. Vérifiez NEXT_PUBLIC_API_URL.',
    payoutPerMinute: 'Par minute',
    category: 'Catégorie',
    activeBudget: 'Budget restant',
  },
  wallet: {
    title: 'Grand livre du portefeuille',
    support:
      'Consultez les gains d’attention, le cashback affilié et les retraits par identifiant utilisateur.',
    userIdLabel: 'ID utilisateur',
    lookup: 'Voir le grand livre',
    balance: 'Solde',
    dailyEarned: 'Gagné aujourd’hui',
    ledgerHeading: 'Écritures récentes',
    emptyLedger: 'Aucune écriture pour le moment.',
    missingUser: 'Saisissez un UUID utilisateur pour charger le solde et l’historique.',
    unavailable: 'Impossible de charger le portefeuille de cet utilisateur.',
  },
  payouts: {
    title: 'Paiements',
    support: 'Des rails régionaux règlent les retraits du grand livre en partie double.',
    userIdLabel: 'ID utilisateur',
    lookup: 'Voir les paiements',
    railsHeading: 'Rails pris en charge',
    statusHeading: 'Demandes récentes',
    empty: 'Aucune demande de paiement pour cet utilisateur.',
    missingUser: 'Saisissez un UUID utilisateur pour lister les paiements.',
    unavailable: 'Impossible de charger les paiements de cet utilisateur.',
    amount: 'Montant',
    destination: 'Destination',
    status: 'Statut',
    rail: 'Rail',
  },
  advertisers: {
    title: 'Touchez l’attention, pas les boîtes de réception',
    support:
      'Achetez des minutes d’attention vérifiées avec plafonds budgétaires, intérêts et attribution affiliée — sans jamais recevoir le contenu des notifications personnelles.',
    pointAttention: 'Payez uniquement pour des heartbeats d’attention vérifiés sur Android.',
    pointAffiliate: 'Suivez les conversions avec des click IDs et des postbacks sécurisés.',
    pointMarkets: 'Ciblez l’Amérique latine et l’Afrique avec devises et rails locaux.',
    cta: 'Voir les alertes en direct',
  },
  privacy: {
    title: 'Confidentialité sur l’appareil',
    support: 'Yaytif sépare le coffre local des notifications des API cloud.',
    onDeviceTitle: 'Reste sur le téléphone',
    onDeviceBody:
      'Titres, corps et expéditeurs des notifications interceptées restent uniquement dans la base Room locale sur Android.',
    backendTitle: 'Ce que stocke le backend',
    backendBody:
      'Profils, centres d’intérêt, campagnes sponsorisées, heartbeats d’attention, attribution affiliée et grand livre des paiements.',
    neverTitle: 'Ce qui ne va jamais dans le cloud',
    neverBody:
      'Aucune API n’accepte, n’enregistre ni ne stocke les titres, corps ou expéditeurs de notifications tierces.',
  },
  common: {
    loading: 'Chargement…',
    language: 'Langue',
    apiBase: 'API',
  },
};
