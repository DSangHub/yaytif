import type { PayoutRail } from '@/lib/api';

export interface MarketProfile {
  countryCode: string;
  displayName: string;
  currency: string;
  callingCode: string;
  defaultLocale: string;
  rails: PayoutRail[];
}

export const PRIMARY_MARKETS: MarketProfile[] = [
  {
    countryCode: 'BR',
    displayName: 'Brazil',
    currency: 'BRL',
    callingCode: '+55',
    defaultLocale: 'pt-BR',
    rails: ['PIX', 'MERCADO_PAGO', 'PAYPAL'],
  },
  {
    countryCode: 'CO',
    displayName: 'Colombia',
    currency: 'COP',
    callingCode: '+57',
    defaultLocale: 'es',
    rails: ['MERCADO_PAGO', 'PAYPAL'],
  },
  {
    countryCode: 'AR',
    displayName: 'Argentina',
    currency: 'ARS',
    callingCode: '+54',
    defaultLocale: 'es',
    rails: ['MERCADO_PAGO', 'PAYPAL'],
  },
  {
    countryCode: 'CL',
    displayName: 'Chile',
    currency: 'CLP',
    callingCode: '+56',
    defaultLocale: 'es',
    rails: ['MERCADO_PAGO', 'PAYPAL'],
  },
  {
    countryCode: 'NG',
    displayName: 'Nigeria',
    currency: 'NGN',
    callingCode: '+234',
    defaultLocale: 'en',
    rails: ['PAYSTACK_OPAY', 'AIRTIME', 'PAYPAL'],
  },
  {
    countryCode: 'KE',
    displayName: 'Kenya',
    currency: 'KES',
    callingCode: '+254',
    defaultLocale: 'sw',
    rails: ['MPESA', 'AIRTIME', 'PAYPAL'],
  },
  {
    countryCode: 'GH',
    displayName: 'Ghana',
    currency: 'GHS',
    callingCode: '+233',
    defaultLocale: 'en',
    rails: ['AIRTIME', 'PAYPAL'],
  },
  {
    countryCode: 'ZA',
    displayName: 'South Africa',
    currency: 'ZAR',
    callingCode: '+27',
    defaultLocale: 'en',
    rails: ['AIRTIME', 'PAYPAL'],
  },
];

export const GLOBAL_FALLBACK_MARKET: MarketProfile = {
  countryCode: 'US',
  displayName: 'Global',
  currency: 'USD',
  callingCode: '+1',
  defaultLocale: 'en',
  rails: ['PAYPAL'],
};

export const ALL_MARKETS: MarketProfile[] = [
  ...PRIMARY_MARKETS,
  GLOBAL_FALLBACK_MARKET,
];

export const PAYOUT_RAIL_LABELS: Record<PayoutRail, string> = {
  PIX: 'PIX',
  MERCADO_PAGO: 'Mercado Pago',
  MPESA: 'M-Pesa',
  PAYSTACK_OPAY: 'Paystack / OPay',
  AIRTIME: 'Airtime',
  PAYPAL: 'PayPal',
};

export const INTEREST_CATEGORIES = [
  'ecommerce',
  'fintech',
  'food_delivery',
  'telecom',
  'entertainment',
  'travel',
] as const;

export function marketForCountry(countryCode: string): MarketProfile {
  const normalized = countryCode.trim().toUpperCase();
  return (
    ALL_MARKETS.find((market) => market.countryCode === normalized) ??
    GLOBAL_FALLBACK_MARKET
  );
}

export function isSupportedCountry(countryCode: string): boolean {
  const normalized = countryCode.trim().toUpperCase();
  return ALL_MARKETS.some((market) => market.countryCode === normalized);
}
