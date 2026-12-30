import { dateLocale, t, tc } from '../i18n';
import type { Notification } from '../types/notification';
import { longDate } from './quoteRequest';
import { euros } from './numbers';
import { vatFactor, vatText } from './vat';

export function notificationText(n: Notification): { heading: string; detail: string; action?: string } {
  const title = tc(n.title);
  switch (n.kind) {
    case 'response': {
      const value = euros(n.price.total * vatFactor(n.price));
      const before = n.previous && euros(n.previous.total * vatFactor(n.previous));
      const vat = vatText(n.price);
      return {
        heading: before ? t('{{name}} corrigiu a proposta', { name: n.name }) : t('{{name}} enviou uma proposta', { name: n.name }),
        detail: `${title} · ${before && before !== value ? t('passou de {{before}} para {{value}}', { before, value }) : value} · ${vat ? t(vat) : t('com IVA')}`,
      };
    }
    case 'opened':
      return { heading: t('{{name}} abriu o pedido', { name: n.name }), detail: title };
    case 'reminder':
      return n.via === 'link'
        ? { heading: t('Ainda não recebeu propostas'), detail: `${title} · ${t('pediu orçamentos há uma semana')}`, action: t('Relembrar empreiteiros') }
        : { heading: t('Já recebeu alguma proposta?'), detail: `${title} · ${t('se lhe devolveram o PDF preenchido, carregue-o para comparar')}`, action: t('Adicionar proposta') };
    case 'version':
      return { heading: t('Há uma versão nova do pedido'), detail: `${title} · ${t('o cliente atualizou o pedido')}`, action: t('Rever a proposta') };
    case 'closing':
      return { heading: t('O pedido fecha em breve'), detail: `${title} · ${t('pode responder ou corrigir até {{date}}', { date: longDate(n.expires_at) })}` };
    case 'closed':
      return { heading: t('O cliente fechou o pedido'), detail: `${title} · ${t('a sua proposta continua guardada')}` };
  }
}

/** Há quanto tempo; a partir de uma semana, a data */
export function timeAgo(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return t('agora mesmo');
  const format = new Intl.RelativeTimeFormat(dateLocale(), { numeric: 'auto' });
  if (minutes < 60) return format.format(-minutes, 'minute');
  if (minutes < 24 * 60) return format.format(-Math.round(minutes / 60), 'hour');
  const days = Math.round(minutes / 60 / 24);
  return days < 7 ? format.format(-days, 'day') : longDate(iso);
}
