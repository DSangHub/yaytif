import type { Dictionary } from '../types';

export const es: Dictionary = {
  meta: {
    title: 'Yaytif — Recompensas de atención y pagos locales',
    description:
      'Alertas patrocinadas con privacidad y rieles de pago locales en LATAM, África y mercados globales.',
  },
  nav: {
    home: 'Inicio',
    alerts: 'Alertas',
    wallet: 'Billetera',
    payouts: 'Pagos',
    advertisers: 'Anunciantes',
    privacy: 'Privacidad',
  },
  brand: {
    name: 'Yaytif',
    tagline: 'Gana por atención. Mantén privadas tus notificaciones.',
  },
  home: {
    headline: 'Cobra por atención — sin subir tu bandeja.',
    support:
      'Las alertas patrocinadas recompensan tiempo de atención verificado. Las notificaciones personales se quedan en el teléfono. Cobra en rieles locales de LATAM y África.',
    ctaAlerts: 'Ver alertas',
    ctaAdvertisers: 'Anunciar',
    privacyNote:
      'Las notificaciones interceptadas nunca salen del dispositivo. La web solo habla con APIs de perfil, alertas, billetera y pagos.',
    marketsHeading: 'Mercados principales',
    marketsSupport:
      'Brasil, Colombia, Argentina, Chile, Nigeria, Kenia, Ghana, Sudáfrica — más PayPal global.',
    railsHeading: 'Rieles de pago locales',
    railsSupport: 'PIX, Mercado Pago, M-Pesa, Paystack/OPay, airetime y PayPal.',
  },
  alerts: {
    title: 'Alertas patrocinadas',
    support: 'Campañas activas para tu mercado. Los pagos de atención entran al ledger de la billetera.',
    countryLabel: 'Mercado',
    empty: 'No hay alertas activas en este mercado ahora.',
    unavailable: 'No se pudo contactar la API de alertas. Revisa NEXT_PUBLIC_API_URL.',
    payoutPerMinute: 'Por minuto',
    category: 'Categoría',
    activeBudget: 'Presupuesto restante',
  },
  wallet: {
    title: 'Ledger de billetera',
    support: 'Consulta ganancias de atención, cashback de afiliados y retiros por ID de usuario.',
    userIdLabel: 'ID de usuario',
    lookup: 'Ver ledger',
    balance: 'Saldo',
    dailyEarned: 'Ganado hoy',
    ledgerHeading: 'Movimientos recientes',
    emptyLedger: 'Aún no hay movimientos.',
    missingUser: 'Ingresa un UUID de usuario para cargar saldo e historial.',
    unavailable: 'No se pudo cargar la billetera de este usuario.',
  },
  payouts: {
    title: 'Pagos',
    support: 'Rieles regionales liquidan retiros del ledger de doble entrada.',
    userIdLabel: 'ID de usuario',
    lookup: 'Ver pagos',
    railsHeading: 'Rieles soportados',
    statusHeading: 'Solicitudes recientes',
    empty: 'No hay solicitudes de pago para este usuario.',
    missingUser: 'Ingresa un UUID de usuario para listar pagos.',
    unavailable: 'No se pudieron cargar los pagos de este usuario.',
    amount: 'Monto',
    destination: 'Destino',
    status: 'Estado',
    rail: 'Riel',
  },
  advertisers: {
    title: 'Llega a la atención, no a las bandejas',
    support:
      'Compra minutos de atención verificados con presupuesto, intereses y atribución de afiliados — sin recibir contenido de notificaciones personales.',
    pointAttention: 'Paga solo por heartbeats de atención verificados en Android.',
    pointAffiliate: 'Rastrea conversiones con click IDs y postbacks seguros al ledger.',
    pointMarkets: 'Apunta mercados LATAM y África con monedas y rieles locales.',
    cta: 'Ver alertas en vivo',
  },
  privacy: {
    title: 'Privacidad en el dispositivo',
    support: 'Yaytif separa la bóveda local de notificaciones de las APIs en la nube.',
    onDeviceTitle: 'Se queda en el teléfono',
    onDeviceBody:
      'Títulos, cuerpos y remitentes de notificaciones interceptadas viven solo en la base Room local en Android.',
    backendTitle: 'Qué guarda el backend',
    backendBody:
      'Perfiles, intereses, campañas patrocinadas, heartbeats de atención, atribución de afiliados y ledger de pagos.',
    neverTitle: 'Qué nunca va a la nube',
    neverBody:
      'Ninguna API acepta, registra ni almacena títulos, cuerpos o remitentes de notificaciones de terceros.',
  },
  common: {
    loading: 'Cargando…',
    language: 'Idioma',
    apiBase: 'API',
  },
};
