import type { Wording } from './en.catalog';

export const ptCatalog: Wording = {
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
  usedBy: (chat) => `usada por ${chat}`,
  anAgent: 'um agente',
};
