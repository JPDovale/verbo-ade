import type { Language } from '../../../../../shared/schemas/settings.schema';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos do navegador embutido. */
export interface Wording {
  readonly browser: string;
  readonly newTab: string;
  readonly closeTab: string;
  /** O nome de uma aba ainda sem página. */
  readonly blank: string;
  readonly back: string;
  readonly forward: string;
  readonly reload: string;
  readonly stop: string;
  readonly address: string;
  /** O convite, sem nenhuma aba aberta. */
  readonly empty: string;
  readonly failed: string;
  /** Quem usa a aba à mostra (o título do chat do agente). */
  readonly usedBy: (chat: string) => string;
}

const EN: Wording = {
  browser: 'Browser',
  newTab: 'New tab',
  closeTab: 'Close tab',
  blank: 'New tab',
  back: 'Back',
  forward: 'Forward',
  reload: 'Reload',
  stop: 'Stop',
  address: 'Address or search',
  empty: 'No tab open. Agents open their own when they need to check something in the browser.',
  failed: 'The browser did not answer.',
  usedBy: (chat) => `used by ${chat || 'an agent'}`,
};

const PT: Wording = {
  browser: 'Navegador',
  newTab: 'Nova aba',
  closeTab: 'Fechar aba',
  blank: 'Nova aba',
  back: 'Voltar',
  forward: 'Avançar',
  reload: 'Recarregar',
  stop: 'Parar',
  address: 'Endereço ou busca',
  empty:
    'Nenhuma aba aberta. Os agentes abrem as deles quando precisam conferir algo no navegador.',
  failed: 'O navegador não respondeu.',
  usedBy: (chat) => `usada por ${chat || 'um agente'}`,
};

const WORDINGS: Readonly<Record<Language, Wording>> = { en: EN, pt: PT };

/** Os textos do navegador embutido, no idioma da interface. */
export function useWording(): Wording {
  return WORDINGS[useText().locale];
}
