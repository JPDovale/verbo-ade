import { ptCatalog as texts } from '../../language/catalogs/pt.catalog';
import type { Wording } from './en.catalog';

export const ptCatalog: Wording = {
  title: 'Fila de comandos',
  of: (name) => `Fila de comandos de ${name}`,
  hint: 'Os comandos de shell dos agentes que casam com um padrão esperam a vez aqui, para os pesados não rodarem uns em cima dos outros. Os outros rodam na hora. Esta fila não é a dos testes.',
  concurrency: 'Rodam juntos',
  concurrencyHint: 'Quantos comandos da fila deste projeto rodam ao mesmo tempo.',
  queued: 'Comandos que esperam a vez',
  queuedHint:
    'Um padrão por linha: um trecho do comando, com * valendo qualquer coisa. Fica em .verbo/commands.yaml.',
  example: 'pnpm test*\nvitest\nplaywright',
  save: 'Salvar',
  saved: 'Salvo. Vale a partir do próximo comando.',
  idle: 'Nenhum comando na fila agora.',
  line: (running, waiting) =>
    `${running} ${texts.states.running}, ${waiting} ${texts.states.waiting}`,
};
