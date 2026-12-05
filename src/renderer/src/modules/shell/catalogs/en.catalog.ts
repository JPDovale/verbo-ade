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
  readonly cpu: string;
  /** A memória na barra (curta) e nos detalhes. */
  readonly ram: string;
  readonly memory: string;
  readonly cores: (count: number) => string;
  /** A memória usada e a total, já escritas em GB. */
  readonly gigabytes: (used: string, total: string) => string;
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
  cpu: 'CPU',
  ram: 'RAM',
  memory: 'Memory',
  cores: (count) => (count === 1 ? '1 core' : `${String(count)} cores`),
  gigabytes: (used, total) => `${used}/${total} GB`,
};
