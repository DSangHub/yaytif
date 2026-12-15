import type { Dictionary } from '../types';

export const ptBR: Dictionary = {
  meta: {
    title: 'Yaytif — Recompensas de atenção e saques locais',
    description:
      'Alertas patrocinados com privacidade e trilhos de pagamento locais na América Latina, África e mercados globais.',
  },
  nav: {
    home: 'Início',
    alerts: 'Alertas',
    wallet: 'Carteira',
    payouts: 'Saques',
    advertisers: 'Anunciantes',
    privacy: 'Privacidade',
  },
  brand: {
    name: 'Yaytif',
    tagline: 'Ganhe pela atenção. Mantenha notificações privadas.',
  },
  home: {
    headline: 'Receba pela atenção — sem enviar sua caixa de entrada.',
    support:
      'Alertas patrocinados recompensam tempo de atenção verificado. Notificações pessoais ficam no celular. Saque em trilhos locais na América Latina e África.',
    ctaAlerts: 'Ver alertas',
    ctaAdvertisers: 'Anunciar',
    privacyNote:
      'Notificações interceptadas nunca saem do dispositivo. A web fala apenas com APIs de perfil, alertas, carteira e saques.',
    marketsHeading: 'Mercados principais',
    marketsSupport:
      'Brasil, Colômbia, Argentina, Chile, Nigéria, Quênia, Gana, África do Sul — e PayPal global.',
    railsHeading: 'Trilhos de pagamento locais',
    railsSupport: 'PIX, Mercado Pago, M-Pesa, Paystack/OPay, crédito e PayPal.',
  },
  alerts: {
    title: 'Alertas patrocinados',
    support: 'Campanhas ativas para o seu mercado. Pagamentos de atenção entram no ledger da carteira.',
    countryLabel: 'Mercado',
    empty: 'Nenhum alerta ativo neste mercado no momento.',
    unavailable: 'Não foi possível acessar a API de alertas. Verifique NEXT_PUBLIC_API_URL.',
    payoutPerMinute: 'Por minuto',
    category: 'Categoria',
    activeBudget: 'Orçamento restante',
  },
  wallet: {
    title: 'Extrato da carteira',
    support: 'Consulte ganhos de atenção, cashback de afiliados e saques por ID de usuário.',
    userIdLabel: 'ID do usuário',
    lookup: 'Ver extrato',
    balance: 'Saldo',
    dailyEarned: 'Ganho hoje',
    ledgerHeading: 'Lançamentos recentes',
    emptyLedger: 'Ainda não há lançamentos.',
    missingUser: 'Informe um UUID de usuário para carregar saldo e extrato.',
    unavailable: 'Não foi possível carregar a carteira deste usuário.',
  },
  payouts: {
    title: 'Saques',
    support: 'Trilhos regionais liquidam retiradas do ledger de dupla entrada.',
    userIdLabel: 'ID do usuário',
    lookup: 'Ver saques',
    railsHeading: 'Trilhos suportados',
    statusHeading: 'Pedidos recentes',
    empty: 'Nenhum pedido de saque para este usuário.',
    missingUser: 'Informe um UUID de usuário para listar saques.',
    unavailable: 'Não foi possível carregar os saques deste usuário.',
    amount: 'Valor',
    destination: 'Destino',
    status: 'Status',
    rail: 'Trilho',
  },
  advertisers: {
    title: 'Alcance atenção, não caixas de entrada',
    support:
      'Compre minutos de atenção verificados com orçamento, interesses e atribuição de afiliados — sem receber conteúdo de notificações pessoais.',
    pointAttention: 'Pague apenas por heartbeats de atenção verificados no Android.',
    pointAffiliate: 'Acompanhe conversões com click IDs e postbacks seguros no ledger.',
    pointMarkets: 'Foque mercados LATAM e África com moedas e trilhos locais.',
    cta: 'Ver alertas ao vivo',
  },
  privacy: {
    title: 'Privacidade no dispositivo',
    support: 'Yaytif separa o cofre local de notificações das APIs na nuvem.',
    onDeviceTitle: 'Fica no celular',
    onDeviceBody:
      'Títulos, corpos e remetentes de notificações interceptadas ficam só no banco Room local no Android.',
    backendTitle: 'O que o backend guarda',
    backendBody:
      'Perfis, interesses, campanhas patrocinadas, heartbeats de atenção, atribuição de afiliados e ledger de saques.',
    neverTitle: 'O que nunca vai para a nuvem',
    neverBody:
      'Nenhuma API aceita, registra ou armazena títulos, corpos ou remetentes de notificações de terceiros.',
  },
  common: {
    loading: 'Carregando…',
    language: 'Idioma',
    apiBase: 'API',
  },
};
