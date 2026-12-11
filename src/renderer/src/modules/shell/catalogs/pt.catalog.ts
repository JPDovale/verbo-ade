import type { Wording } from './en.catalog';

export const ptCatalog: Wording = {
  usageOf: (label) => `Uso de ${label}`,
  plan: (plan) => `Plano ${plan}`,
  quotaWindows: {
    session: '5 horas',
    weekly: 'Semana',
    opus: 'Opus (semana)',
    sonnet: 'Sonnet (semana)',
    other: 'Outra',
  },
  resets: (moment) => `Recomeça ${moment}`,
  usageUnknown: 'Não deu para ler o uso agora.',
  updateReady: (version) => `A versão ${version} está pronta: reiniciar para atualizar`,
  machine: 'Uso da máquina',
  cpu: 'CPU',
  ram: 'RAM',
  memory: 'Memória',
  cores: (count) => (count === 1 ? '1 núcleo' : `${String(count)} núcleos`),
  gigabytes: (used, total) => `${used}/${total} GB`,
  limits: 'Limites da máquina',
  limitsSummed: 'somando todos os projetos',
  limitKinds: {
    tests: 'Execuções de testes',
    sandboxes: 'Sandboxes no ar',
    commands: 'Comandos da fila',
  },
  inUseOf: (running, limit) => `${String(running)} de ${String(limit)} em uso`,
  inUseUnlimited: (running) => `${String(running)} em uso · Sem limite`,
  unlimited: 'Sem limite',
  limitOnly: (limit) => `Limite de ${String(limit)}`,
  unread: '–',
  queuedCount: (queued) => `${String(queued)} na fila`,
  limitsSpoken: (tests, sandboxes, commands) =>
    `Limites da máquina: testes ${tests}, sandboxes ${sandboxes}, comandos ${commands}`,
};
