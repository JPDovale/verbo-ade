/** Os textos da moldura do app (o uso das contas e da máquina e a atualização, na barra de título). */
export interface Wording {
  /** O nome do botão de uso de uma conta. */
  readonly usageOf: (label: string) => string;
  readonly plan: (plan: string) => string;
  readonly quotaWindows: Readonly<
    Record<'session' | 'weekly' | 'opus' | 'sonnet' | 'other', string>
  >;
  /** Quando a janela recomeça (o dia da semana e a hora já escritos, no fuso de quem usa). */
  readonly resets: (moment: string) => string;
  readonly usageUnknown: string;
  /** O botão da versão nova já baixada: clicar reinicia o app e a instala. */
  readonly updateReady: (version: string) => string;
  /** O botão do uso da máquina (a CPU e a memória) e o título dos detalhes. */
  readonly machine: string;
  /** Com máquinas remotas ligadas, o botão do uso de cada uma (pelo nome dela). */
  readonly machineOf: (name: string) => string;
  /** Nos detalhes de uma máquina conectada cujo uso não deu para ler. */
  readonly noReading: string;
  /** O item das máquinas fora de foco, quando são muitas: quantas, e o que ele abre. */
  readonly otherMachines: (count: number) => string;
  readonly otherMachinesSpoken: string;
  readonly cpu: string;
  /** A memória na barra (curta) e nos detalhes. */
  readonly ram: string;
  readonly memory: string;
  readonly cores: (count: number) => string;
  /** O disco na barra (o mais cheio) e nos detalhes. */
  readonly disk: string;
  /** Cada disco nos detalhes: o da pasta privada e o dos contêineres, quando é outro. */
  readonly volumes: Readonly<Record<'private' | 'containers', string>>;
  /** O título das contas conectadas na máquina, nos detalhes. */
  readonly accounts: string;
  /** A memória usada e a total, já escritas em GB. */
  readonly gigabytes: (used: string, total: string) => string;
  /** O botão dos limites da máquina e o título dos detalhes. */
  readonly limits: string;
  /** Embaixo do título: as contagens são de todos os projetos. */
  readonly limitsSummed: string;
  /** O nome de cada limite nos detalhes. */
  readonly limitKinds: Readonly<Record<'tests' | 'sandboxes' | 'commands', string>>;
  /** Com limite: quantos ocupam uma vaga, de quantas. */
  readonly inUseOf: (running: number, limit: number) => string;
  /** Sem limite: quantos rodam. */
  readonly inUseUnlimited: (running: number) => string;
  /** Sem limite e sem contagem. */
  readonly unlimited: string;
  /** Só o limite, quando a contagem não deu para ler. */
  readonly limitOnly: (limit: number) => string;
  /** O limite de uma remota que não deu para ler (diferente de sem limite), sem contagem. */
  readonly limitUnknown: string;
  /** O limite de uma remota que não deu para ler: quantos rodam, de um traço no lugar do limite. */
  readonly inUseLimitUnknown: (running: number) => string;
  /** No botão, no lugar da contagem que não deu para ler. */
  readonly unread: string;
  /** Quantos esperam a vez. */
  readonly queuedCount: (queued: number) => string;
  /** O que o botão dos limites diz a quem não o vê: o uso da fila de comandos. */
  readonly limitsSpoken: (commands: string) => string;
}

export const enCatalog: Wording = {
  usageOf: (label) => `Usage of ${label}`,
  plan: (plan) => `${plan} plan`,
  quotaWindows: {
    session: '5 hours',
    weekly: 'Week',
    opus: 'Opus (week)',
    sonnet: 'Sonnet (week)',
    other: 'Other',
  },
  resets: (moment) => `Resets ${moment}`,
  usageUnknown: 'Could not read the usage now.',
  updateReady: (version) => `Version ${version} is ready: restart to update`,
  machine: 'Machine usage',
  machineOf: (name) => `Usage of ${name}`,
  noReading: 'No usage reading now.',
  otherMachines: (count) => `+${String(count)}`,
  otherMachinesSpoken: 'Other machines',
  cpu: 'CPU',
  ram: 'RAM',
  memory: 'Memory',
  cores: (count) => (count === 1 ? '1 core' : `${String(count)} cores`),
  disk: 'Disk',
  volumes: { private: 'Private folder', containers: 'Containers' },
  accounts: 'Accounts',
  gigabytes: (used, total) => `${used}/${total} GB`,
  limits: 'Machine limits',
  limitsSummed: 'summing every project',
  limitKinds: { tests: 'Test runs', sandboxes: 'Sandboxes up', commands: 'Queued commands' },
  inUseOf: (running, limit) => `${String(running)} of ${String(limit)} in use`,
  inUseUnlimited: (running) => `${String(running)} in use · No limit`,
  unlimited: 'No limit',
  limitOnly: (limit) => `Limit of ${String(limit)}`,
  limitUnknown: 'Limit unknown',
  inUseLimitUnknown: (running) => `${String(running)} of – in use`,
  unread: '–',
  queuedCount: (queued) => `${String(queued)} queued`,
  limitsSpoken: (commands) => `Machine limits: commands ${commands}`,
};
