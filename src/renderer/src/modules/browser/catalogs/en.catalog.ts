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
  /** Quem usa a aba à mostra (o título do chat do agente, ou um agente sem título). */
  readonly usedBy: (chat: string) => string;
  readonly anAgent: string;
}

export const enCatalog: Wording = {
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
  usedBy: (chat) => `used by ${chat}`,
  anAgent: 'an agent',
};
