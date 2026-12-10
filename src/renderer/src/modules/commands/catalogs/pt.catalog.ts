import { ptCatalog as texts } from '../../language/catalogs/pt.catalog';
import type { Wording } from './en.catalog';

export const ptCatalog: Wording = {
  title: 'Fila de comandos',
  of: (name) => `Fila de comandos de ${name}`,
  concurrency: 'Rodam juntos',
  queued: 'Comandos que esperam a vez',
  queuedHint: 'Um trecho do comando; * vale qualquer coisa.',
  newPattern: 'Novo padrão (Enter adiciona)',
  removePattern: (pattern) => `Tirar ${pattern}`,
  running: 'Rodando',
  waiting: 'Esperando',
  save: 'Salvar',
  saved: 'Salvo. Vale a partir do próximo comando.',
  idle: 'Nenhum comando na fila agora.',
  machine: 'máquina',
  line: (running, waiting) =>
    `${running} ${texts.states.running}, ${waiting} ${texts.states.waiting}`,
};
