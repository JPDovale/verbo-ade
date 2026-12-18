import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { MachineUsage } from '../../../../../shared/schemas/machine.schema';
import type { MachineAccount, MachineJobs } from '../../../../../shared/schemas/remote.schema';
import { MachineComponent } from './machine.component';

const GB = 1024 ** 3;
const calm: MachineUsage = { cpu: 25.4, cores: 8, memory: { used: 12 * GB, total: 32 * GB } };
const loaded: MachineUsage = { cpu: 96, cores: 1, memory: { used: 26 * GB, total: 32 * GB } };

/** Uma máquina com os discos: os contêineres quase cheios (o primeiro) e a pasta privada. */
const disked: MachineUsage = {
  ...calm,
  disk: [
    { kind: 'containers', used: 460 * GB, free: 40 * GB, total: 500 * GB },
    { kind: 'private', used: 100 * GB, free: 150 * GB, total: 250 * GB },
  ],
};

/** Uma máquina com uma GPU em 37%, com 8 de 24 GB da memória dela em uso. */
const gpued: MachineUsage = {
  ...calm,
  gpu: [{ name: 'NVIDIA GeForce RTX 4090', used: 37, memory: { used: 8 * GB, total: 24 * GB } }],
};

/** Uma GPU apertada (75%) com a memória quase toda tomada (90%). */
const hot: MachineUsage = {
  ...calm,
  gpu: [{ name: 'NVIDIA A100', used: 75, memory: { used: 72 * GB, total: 80 * GB } }],
};

/** Duas GPUs, a mais usada primeiro (como o servidor manda). */
const twin: MachineUsage = {
  ...calm,
  gpu: [
    { name: 'NVIDIA A100', used: 91, memory: { used: 40 * GB, total: 80 * GB } },
    { name: 'NVIDIA T4', used: 10, memory: { used: 1 * GB, total: 16 * GB } },
  ],
};

/** Os testes, 1 de 2 com 3 na fila; os sandboxes, 2 de 2 (cheio). */
const jobs: MachineJobs = {
  tests: { limit: 2, occupancy: { running: 1, queued: 3 } },
  sandboxes: { limit: 2, occupancy: { running: 2, queued: 0 } },
};

/** Os mesmos limites com a fila de comandos: 1 de 4 em uso, com 2 na fila. */
const queued: MachineJobs = {
  ...jobs,
  commands: { limit: 4, occupancy: { running: 1, queued: 2 } },
};

/** Uma conta de cada estado e a da hospedagem do código. */
const accounts: readonly MachineAccount[] = [
  { kind: 'provider', id: 'codex-casa', provider: 'codex', label: 'Casa', status: null },
  {
    kind: 'provider',
    id: 'claude-code-pessoal',
    provider: 'claude-code',
    label: 'Pessoal',
    status: { signedIn: true, detail: 'Conectada.' },
  },
  {
    kind: 'provider',
    id: 'codex-trabalho',
    provider: 'codex',
    label: 'Trabalho',
    status: { signedIn: false, detail: 'O login expirou.' },
  },
  { kind: 'code-host', id: 'github-t1', host: 'github', login: 'ana' },
];

const FORJA = { name: 'Forja de build', state: 'connected', error: null, focused: false } as const;

/** O que o botão do quadro da Forja (com os discos e os limites) mostra no passo dado. */
function shown(step: 'full' | 'nameless' | 'countless' | 'diskless'): string | null {
  return within(
    render(<MachineComponent jobs={jobs} machine={FORJA} step={step} usage={disked} />).container,
  ).getByRole('button').textContent;
}

/** As cores das barrinhas do botão, na ordem (a CPU, depois a memória). */
function tonesOf(button: HTMLElement): (string | null)[] {
  return Array.from(button.querySelectorAll('rect:last-child')).map((bar) =>
    bar.getAttribute('class'),
  );
}

describe('MachineComponent', () => {
  test('[SHMCHC-BUS-U01] nothing before the first reading', () => {
    const { container } = render(<MachineComponent usage={null} />);
    expect(container.innerHTML).toBe('');
  });

  test('[SHMCHC-BUS-U02] one compact button: the CPU in percent and the memory used and total, each with a bar in the colour of its state', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<MachineComponent usage={calm} />);
    const button = within(container).getByRole('button', { name: 'Machine usage' });
    expect(button.textContent).toBe('CPU100%25%RAM32.0/32.0 GB12.0/32.0 GB');
    expect(tonesOf(button)).toStrictEqual(['fill-positive', 'fill-positive']);
    expect(within(button).getByText('25%').className).toBe(
      'inline-block shrink-0 text-left whitespace-nowrap text-xs text-muted tabular-nums',
    );
    expect(within(button).getByText('CPU').className).toBe('min-w-0 truncate text-xs text-faint');
  });

  test('[SHMCHC-BUS-U03] a machine almost full turns red, and a tight one amber', () => {
    const { container } = render(<MachineComponent usage={loaded} />);
    const button = within(container).getByRole('button', { name: 'Machine usage' });
    expect(tonesOf(button)).toStrictEqual(['fill-danger', 'fill-accent']);
  });

  test('[SHMCHC-BUS-U04] opened, the details: the CPU with the cores, and the memory in percent with used and total', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(<MachineComponent usage={loaded} />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Uso da máquina' }));
    expect(view.getByText('Memória').tagName).toBe('SPAN');
    expect(view.getByText('1 núcleo').className).toBe('text-xs text-faint');
    expect(view.getByText('81%').className).toBe(
      'inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums',
    );
    expect(view.getAllByText('26,0/32,0 GB').map((node) => node.tagName)).toStrictEqual([
      'SPAN',
      'P',
    ]);
    document.documentElement.lang = 'en';
  });

  test('[SHMCHC-BUS-U05] in the button the CPU keeps the width of 100% from 0 to 100%, the number right after its name and the room left after it: what comes after does not move', () => {
    document.documentElement.lang = 'en';
    const idle = render(<MachineComponent usage={{ ...calm, cpu: 0 }} />);
    const nine = render(<MachineComponent usage={{ ...calm, cpu: 9 }} />);
    const twelve = render(<MachineComponent usage={{ ...calm, cpu: 12 }} />);
    const full = render(<MachineComponent usage={{ ...calm, cpu: 100 }} />);
    expect(within(idle.container).getByText('CPU').nextElementSibling?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>0%</span>',
    );
    expect(within(nine.container).getByText('CPU').nextElementSibling?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>9%</span>',
    );
    expect(within(twelve.container).getByText('CPU').nextElementSibling?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>12%</span>',
    );
    expect(within(full.container).getByText('CPU').nextElementSibling?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>100%</span>',
    );
    expect(within(full.container).getByRole('button').getAttribute('aria-label')).toBe(
      'Machine usage',
    );
  });

  test('[SHMCHC-BUS-U06] in the button the memory keeps the width of the whole memory in use, 9.0 or 12.0 of 32.0 GB, right after its name', () => {
    document.documentElement.lang = 'en';
    const nine = render(
      <MachineComponent usage={{ ...calm, memory: { used: 9 * GB, total: 32 * GB } }} />,
    );
    const twelve = render(<MachineComponent usage={calm} />);
    expect(within(nine.container).getByText('RAM').nextElementSibling?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">32.0/32.0 GB</span>9.0/32.0 GB</span>',
    );
    expect(within(twelve.container).getByText('RAM').nextElementSibling?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">32.0/32.0 GB</span>12.0/32.0 GB</span>',
    );
  });

  test('[SHMCHC-BUS-U07] opened, the CPU and the memory in percent keep the width of 100%, to the right', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<MachineComponent usage={{ ...calm, cpu: 9 }} />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Machine usage' }));
    // A linha da CPU fica em cima da barra, que fica em cima dos núcleos.
    const cpu = view.getByText('8 cores').previousElementSibling?.previousElementSibling;
    expect(cpu?.lastElementChild?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>9%</span>',
    );
    expect(view.getByText('Memory').nextElementSibling?.nextElementSibling?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>38%</span>',
    );
  });

  test('[SHMCHC-BUS-U08] with a name, the button carries the dot of the connection and the short name before the meters and says whose usage it is; the one in focus stands out, and the details open with the whole name and the dot', () => {
    document.documentElement.lang = 'en';
    const machine = { name: 'Fazenda de build', state: 'connected', error: null } as const;
    const { container, rerender } = render(
      <MachineComponent machine={{ ...machine, focused: true }} usage={calm} />,
    );
    const view = within(container);
    const button = view.getByRole('button', { name: 'Usage of Fazenda de build' });
    expect(button.textContent).toBe('ConnectedFazenda de …CPU100%25%RAM32.0/32.0 GB12.0/32.0 GB');
    expect(within(button).getByText('Fazenda de …').className).toBe(
      'min-w-0 truncate text-xs text-text',
    );
    fireEvent.click(button);
    expect(view.getByText('Fazenda de build').getAttribute('title')).toBe('Fazenda de build');
    expect(
      view.getAllByRole('img', { name: 'Connected' }).map((dot) => dot.getAttribute('class')),
    ).toStrictEqual([
      'size-2 shrink-0 fill-current text-positive',
      'size-2 shrink-0 fill-current text-positive',
    ]);
    expect(view.getByText('8 cores').className).toBe('text-xs text-faint');
    rerender(<MachineComponent machine={{ ...machine, focused: false }} usage={calm} />);
    expect(within(button).getByText('Fazenda de …').className).toBe(
      'min-w-0 truncate text-xs text-faint',
    );
  });

  test('[SHMCHC-BUS-U09] a named machine with no connection shows its name with the dot of the state instead of the meters, and the details say the state and what ssh said', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(
      <MachineComponent
        machine={{
          name: 'Nuvem',
          state: 'unauthorized',
          error: 'Permission denied (publickey).',
          focused: false,
        }}
        usage={null}
      />,
    );
    const view = within(container);
    const button = view.getByRole('button', { name: 'Uso de Nuvem' });
    expect(button.textContent).toBe('Acesso negadoNuvem');
    expect(button.querySelectorAll('rect')).toHaveLength(0);
    fireEvent.click(button);
    expect(view.getByText('Acesso negado', { selector: 'p' }).className).toBe('text-xs text-muted');
    expect(view.getByText('Permission denied (publickey).').className).toBe('text-xs text-faint');
    document.documentElement.lang = 'en';
  });

  test('[SHMCHC-BUS-U10] a connected machine whose usage did not read says so; bare, only the details show, with no button', () => {
    document.documentElement.lang = 'en';
    const machine = { name: 'Porão', state: 'connected', error: null, focused: false } as const;
    const unread = render(<MachineComponent bare machine={machine} usage={null} />);
    expect(within(unread.container).queryByRole('button')).toBe(null);
    expect(within(unread.container).getByText('No usage reading now.').className).toBe(
      'text-xs text-muted',
    );
    const read = render(<MachineComponent bare machine={machine} usage={loaded} />);
    expect(within(read.container).queryByRole('button')).toBe(null);
    expect(within(read.container).getByText('1 core').className).toBe('text-xs text-faint');
    expect(within(read.container).getByText('Porão').tagName).toBe('SPAN');
  });

  test('[SHMCHC-BUS-U11] one case per step: in full the name, the maxima and the disk; then without the name, without the maxima, and without the disk', () => {
    document.documentElement.lang = 'en';
    expect(shown('full')).toBe(
      'ConnectedForja de bu…CPU100%25%RAM32.0/32.0 GB12.0/32.0 GBDisk100%92%99/21/299/22/2',
    );
    expect(shown('nameless')).toBe(
      'ConnectedCPU100%25%RAM32.0/32.0 GB12.0/32.0 GBDisk100%92%99/21/299/22/2',
    );
    expect(shown('countless')).toBe(
      'ConnectedCPU100%25%RAM32.0/32.0 GB12.0/32.0 GBDisk100%92%991992',
    );
    expect(shown('diskless')).toBe('ConnectedCPU100%25%RAM32.0/32.0 GB12.0/32.0 GB991992');
  });

  test('[SHMCHC-BUS-U12] the gauges stand upright in the colour of their state, the disk is the fullest one, and the limits carry the tone of their occupancy', () => {
    const { container } = render(<MachineComponent jobs={jobs} usage={disked} />);
    const button = within(container).getByRole('button');
    expect(
      Array.from(button.querySelectorAll('svg[viewBox="0 0 4 100"] rect:last-child')).map((bar) => [
        bar.getAttribute('class'),
        bar.getAttribute('height'),
      ]),
    ).toStrictEqual([
      ['fill-positive', '25'],
      ['fill-positive', '38'],
      ['fill-danger', '92'],
    ]);
    expect(
      Array.from(button.querySelectorAll('svg[data-icon]')).map((icon) => [
        icon.getAttribute('data-icon'),
        icon.classList.item(icon.classList.length - 1),
      ]),
    ).toStrictEqual([
      ['lab', 'text-positive'],
      ['sandbox', 'text-accent'],
    ]);
  });

  test('[SHMCHC-BUS-U13] the machine in focus stands out in its frame, and the limits show in the frame in focus as in one out of focus', () => {
    const focused = render(
      <MachineComponent jobs={jobs} machine={{ ...FORJA, focused: true }} usage={calm} />,
    ).container;
    const out = render(<MachineComponent jobs={jobs} machine={FORJA} usage={calm} />).container;
    expect(focused.firstElementChild?.className).toBe(
      'flex h-7 shrink-0 items-center rounded-lg border border-line-strong bg-line',
    );
    expect(out.firstElementChild?.className).toBe(
      'flex h-7 shrink-0 items-center rounded-lg border border-line',
    );
    expect(
      [focused, out].map((frame) =>
        Array.from(frame.querySelectorAll('svg[data-icon]'), (icon) =>
          icon.getAttribute('data-icon'),
        ),
      ),
    ).toStrictEqual([
      ['lab', 'sandbox'],
      ['lab', 'sandbox'],
    ]);
  });

  test('[SHMCHC-BUS-U14] without a limit only the in use shows, and a count not read shows the dash', () => {
    const loose: MachineJobs = {
      tests: { limit: null, occupancy: { running: 4, queued: 0 } },
      sandboxes: { limit: 3, occupancy: null },
    };
    const { container } = render(<MachineComponent jobs={loose} usage={calm} />);
    const view = within(container);
    const button = view.getByRole('button');
    expect(button.textContent).toBe('CPU100%25%RAM32.0/32.0 GB12.0/32.0 GB99499/3–/3');
    fireEvent.click(button);
    expect(view.getByText('4 in use · No limit').tagName).toBe('SPAN');
    expect(view.getByText('Limit of 3').tagName).toBe('SPAN');
  });

  test('[SHMCHC-BUS-U15] opened, a line per disk with used and total in GB, and the limits with how many wait', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(<MachineComponent jobs={jobs} usage={disked} />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Uso da máquina' }));
    expect(
      ['Contêineres', 'Pasta privada'].map((name) => view.getByText(name).tagName),
    ).toStrictEqual(['SPAN', 'SPAN']);
    expect(view.getByText('460,0/500,0 GB').className).toBe('text-xs text-faint');
    expect(view.getByText('100,0/250,0 GB').className).toBe('text-xs text-faint');
    expect(view.getByText('1 de 2 em uso').tagName).toBe('SPAN');
    expect(view.getByText('2 de 2 em uso').tagName).toBe('SPAN');
    expect(view.getByText('3 na fila').className).toBe('text-xs text-faint');
    document.documentElement.lang = 'en';
  });

  test('[SHMCHC-BUS-U16] the accounts: a mark each in the bar; opened, in the states of Settings: checking, connected, or out with the reason, and the code host connected with its login', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(<MachineComponent accounts={accounts} usage={calm} />);
    const view = within(container);
    const button = view.getByRole('button');
    expect(
      Array.from(button.querySelectorAll('svg[viewBox="0 0 32 32"]'), (brand) =>
        brand.getAttribute('aria-label'),
      ),
    ).toStrictEqual(['Codex', 'Claude Code', 'Codex', 'GitHub']);
    fireEvent.click(button);
    expect(
      Array.from(container.querySelectorAll('svg[viewBox="0 0 8 8"]'), (dot) => [
        dot.getAttribute('aria-label'),
        dot.getAttribute('class'),
      ]),
    ).toStrictEqual([
      ['Verificando', 'size-2 shrink-0 fill-current animate-pulse text-faint'],
      ['Conectada', 'size-2 shrink-0 fill-current text-positive'],
      ['O login expirou.', 'size-2 shrink-0 fill-current text-danger'],
      ['Conectada', 'size-2 shrink-0 fill-current text-positive'],
    ]);
    expect(
      ['Casa', 'Pessoal', 'Trabalho', 'ana'].map((name) => view.getByText(name).tagName),
    ).toStrictEqual(['SPAN', 'SPAN', 'SPAN', 'SPAN']);
    expect(view.getByText('Contas').tagName).toBe('SPAN');
    document.documentElement.lang = 'en';
  });

  test('[SHMCHC-BUS-U17] a machine with an older server, without disks, limits or accounts, shows its frame with what it has, with no error', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<MachineComponent machine={FORJA} usage={calm} />);
    const view = within(container);
    const button = view.getByRole('button', { name: 'Usage of Forja de build' });
    expect(button.textContent).toBe('ConnectedForja de bu…CPU100%25%RAM32.0/32.0 GB12.0/32.0 GB');
    fireEvent.click(button);
    expect([view.queryByText('Accounts'), view.queryByText('Test runs')]).toStrictEqual([
      null,
      null,
    ]);
  });

  test('[SHMCHC-BUS-U18] with only the local machine, the same frame, without the name nor the dot', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <MachineComponent accounts={accounts.slice(3)} jobs={jobs} usage={disked} />,
    );
    expect(container.firstElementChild?.className).toBe(
      'flex h-7 shrink-0 items-center rounded-lg border border-line',
    );
    const button = within(container).getByRole('button', { name: 'Machine usage' });
    expect(button.textContent).toBe(
      'CPU100%25%RAM32.0/32.0 GB12.0/32.0 GBDisk100%92%99/21/299/22/2',
    );
    expect(within(button).getByRole('img', { name: 'GitHub' }).tagName).toBe('svg');
  });

  test('[SHMCHC-BUS-U19] opened, the tests and the sandboxes are the line of each limit: the use in the width of two digits and the bar in its tone', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(<MachineComponent jobs={jobs} usage={calm} />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Uso da máquina' }));
    expect(
      Array.from(container.querySelectorAll('svg[viewBox="0 0 100 4"] rect:last-child'), (bar) => [
        bar.getAttribute('class'),
        bar.getAttribute('width'),
      ]),
    ).toStrictEqual([
      ['fill-positive', '25'],
      ['fill-positive', '38'],
      ['fill-positive', '50'],
      ['fill-accent', '100'],
    ]);
    expect(view.getByText('2 de 2 em uso').outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99 de 2 em uso</span>2 de 2 em uso</span>',
    );
    document.documentElement.lang = 'en';
  });

  test('[SHMCHC-BUS-U20] an account out keeps its whole name, with the reason in a line of its own below, in the danger tone', () => {
    document.documentElement.lang = 'pt';
    const out: readonly MachineAccount[] = [
      {
        kind: 'provider',
        id: 'codex-trabalho',
        provider: 'codex',
        label: 'Codex trabalho',
        status: { signedIn: false, detail: 'Login expirado: entre de novo' },
      },
    ];
    const { container } = render(<MachineComponent accounts={out} usage={calm} />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Uso da máquina' }));
    expect(view.getByText('Codex trabalho').getAttribute('title')).toBe('Codex trabalho');
    expect(view.getByText('Login expirado: entre de novo', { selector: 'p' }).className).toBe(
      'text-xs text-danger',
    );
    expect(view.queryByText('Login expirado: entre de novo', { selector: 'span' })).toBe(null);
    document.documentElement.lang = 'en';
  });

  test('[SHMCHC-BUS-U21] the frame shows the command queue as the other limits: in use, of the limit; without a limit only the in use; without the maxima only the in use', () => {
    document.documentElement.lang = 'en';
    const loose: MachineJobs = {
      ...queued,
      commands: { limit: null, occupancy: { running: 3, queued: 0 } },
    };
    const full = render(<MachineComponent jobs={queued} machine={FORJA} usage={calm} />);
    const unlimited = render(<MachineComponent jobs={loose} machine={FORJA} usage={calm} />);
    const countless = render(
      <MachineComponent jobs={queued} machine={FORJA} step="countless" usage={calm} />,
    );
    const button = within(full.container).getByRole('button');
    expect(button.textContent).toBe(
      'ConnectedForja de bu…CPU100%25%RAM32.0/32.0 GB12.0/32.0 GB99/21/299/22/299/41/4',
    );
    expect(
      Array.from(button.querySelectorAll('svg[data-icon]'), (icon) => [
        icon.getAttribute('data-icon'),
        icon.classList.item(icon.classList.length - 1),
      ]),
    ).toStrictEqual([
      ['lab', 'text-positive'],
      ['sandbox', 'text-accent'],
      ['queued', 'text-positive'],
    ]);
    expect(within(unlimited.container).getByRole('button').textContent).toBe(
      'ConnectedForja de bu…CPU100%25%RAM32.0/32.0 GB12.0/32.0 GB99/21/299/22/2993',
    );
    expect(within(countless.container).getByRole('button').textContent).toBe(
      'ConnectedCPU100%25%RAM32.0/32.0 GB12.0/32.0 GB991992991',
    );
  });

  test('[SHMCHC-BUS-U22] opened, the command queue is a line as the other limits: the use, the bar in its tone and how many wait', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(<MachineComponent jobs={queued} usage={calm} />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Uso da máquina' }));
    expect(view.getByText('Comandos da fila').tagName).toBe('SPAN');
    expect(view.getByText('1 de 4 em uso').tagName).toBe('SPAN');
    expect(view.getByText('2 na fila').className).toBe('text-xs text-faint');
    expect(
      Array.from(container.querySelectorAll('svg[viewBox="0 0 100 4"] rect:last-child'), (bar) => [
        bar.getAttribute('class'),
        bar.getAttribute('width'),
      ]),
    ).toStrictEqual([
      ['fill-positive', '25'],
      ['fill-positive', '38'],
      ['fill-positive', '50'],
      ['fill-accent', '100'],
      ['fill-positive', '25'],
    ]);
    document.documentElement.lang = 'en';
  });

  test('[SHMCHC-BUS-U23] limits from an older server, without the command queue, show the tests and the sandboxes with no error', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<MachineComponent jobs={jobs} machine={FORJA} usage={calm} />);
    const view = within(container);
    const button = view.getByRole('button', { name: 'Usage of Forja de build' });
    expect(
      Array.from(button.querySelectorAll('svg[data-icon]'), (icon) =>
        icon.getAttribute('data-icon'),
      ),
    ).toStrictEqual(['lab', 'sandbox']);
    fireEvent.click(button);
    expect([
      view.getByText('Test runs').tagName,
      view.getByText('Sandboxes up').tagName,
      view.queryByText('Queued commands'),
    ]).toStrictEqual(['SPAN', 'SPAN', null]);
  });

  test('[SHMCHC-BUS-U24] what goes on in the project shows in the details only when given, after the limits and before the accounts; the bare frame does not show it', () => {
    document.documentElement.lang = 'en';
    const running = <p>Neste projeto</p>;
    const given = render(
      <MachineComponent
        accounts={accounts.slice(3)}
        jobs={queued}
        machine={{ ...FORJA, focused: true }}
        running={running}
        usage={calm}
      />,
    ).container;
    const local = render(
      <MachineComponent jobs={queued} running={running} usage={calm} />,
    ).container;
    const none = render(<MachineComponent jobs={queued} machine={FORJA} usage={calm} />).container;
    const bare = render(
      <MachineComponent bare jobs={queued} machine={FORJA} running={running} usage={calm} />,
    ).container;
    fireEvent.click(within(given).getByRole('button'));
    fireEvent.click(within(local).getByRole('button'));
    fireEvent.click(within(none).getByRole('button'));
    const panel = within(given).getByText('Neste projeto').parentElement;
    expect(Array.from(panel?.children ?? [], (part) => part.textContent)).toStrictEqual([
      'ConnectedForja de build',
      'CPU100%25%8 cores',
      'Memory100%38%12.0/32.0 GB',
      'Test runs99 of 2 in use1 of 2 in use3 queued',
      'Sandboxes up99 of 2 in use2 of 2 in use',
      'Queued commands99 of 4 in use1 of 4 in use2 queued',
      'Neste projeto',
      'AccountsanaConnectedConnected',
    ]);
    expect(within(local).getByText('Neste projeto').tagName).toBe('P');
    expect([
      within(none).queryByText('Neste projeto'),
      within(bare).queryByText('Neste projeto'),
    ]).toStrictEqual([null, null]);
  });

  test('[SHMCHC-BUS-U25] with the details opened by the pointer over the frame, a button of what goes on in the project is still pressed, without the details closing first', () => {
    document.documentElement.lang = 'en';
    const pressed: string[] = [];
    const { container } = render(
      <MachineComponent
        jobs={queued}
        machine={{ ...FORJA, focused: true }}
        running={
          <button onClick={() => pressed.push('tests')} type="button">
            Tests
          </button>
        }
        usage={calm}
      />,
    );
    const view = within(container);
    const root = view.getByRole('button', { name: 'Usage of Forja de build' }).parentElement;
    fireEvent.pointerEnter(root ?? container);
    const tests = view.getByRole('button', { name: 'Tests' });
    fireEvent.pointerDown(tests);
    fireEvent.click(tests);
    expect(pressed).toStrictEqual(['tests']);
    expect(view.getByRole('button', { name: 'Tests' }).textContent).toBe('Tests');
  });

  test('[SHMCHC-BUS-U26] with a GPU, the button shows it after the memory: the GPU in percent and its memory used and total, each with a bar in the colour of its state', () => {
    document.documentElement.lang = 'en';
    const calmView = within(render(<MachineComponent usage={gpued} />).container);
    const button = calmView.getByRole('button', { name: 'Machine usage' });
    expect(button.textContent).toBe(
      'CPU100%25%RAM32.0/32.0 GB12.0/32.0 GBGPU100%37%VRAM24.0/24.0 GB8.0/24.0 GB',
    );
    expect(tonesOf(button)).toStrictEqual([
      'fill-positive',
      'fill-positive',
      'fill-positive',
      'fill-positive',
    ]);
    const hotView = within(render(<MachineComponent usage={hot} />).container);
    expect(tonesOf(hotView.getByRole('button', { name: 'Machine usage' }))).toStrictEqual([
      'fill-positive',
      'fill-positive',
      'fill-accent',
      'fill-danger',
    ]);
  });

  test('[SHMCHC-BUS-U27] with two GPUs, the button shows the first; opened, each one has its use with the name of the device below and its memory with used and total', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(<MachineComponent usage={twin} />);
    const view = within(container);
    const button = view.getByRole('button', { name: 'Uso da máquina' });
    expect(button.textContent).toBe(
      'CPU100%25%RAM32,0/32,0 GB12,0/32,0 GBGPU100%91%VRAM80,0/80,0 GB40,0/80,0 GB',
    );
    fireEvent.click(button);
    expect(view.getByText('NVIDIA A100').className).toBe('text-xs text-faint');
    expect(view.getByText('NVIDIA T4').className).toBe('text-xs text-faint');
    expect(view.getAllByText('Memória da GPU').map((node) => node.tagName)).toStrictEqual([
      'SPAN',
      'SPAN',
    ]);
    expect(view.getByText('1,0/16,0 GB').className).toBe('text-xs text-faint');
    expect(view.getByText('6%').className).toBe(
      'inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums',
    );
    expect(container.textContent).toBe(
      'CPU100%25%RAM32,0/32,0 GB12,0/32,0 GBGPU100%91%VRAM80,0/80,0 GB40,0/80,0 GBUso da máquinaCPU100%25%8 núcleosMemória100%38%12,0/32,0 GBGPU100%91%NVIDIA A100Memória da GPU100%50%40,0/80,0 GBGPU100%10%NVIDIA T4Memória da GPU100%6%1,0/16,0 GB',
    );
    document.documentElement.lang = 'en';
  });

  test('[SHMCHC-BUS-U28] the GPU stands before the disk, upright in the colour of its state, and stays when the disk leaves the button', () => {
    document.documentElement.lang = 'en';
    const usage = { ...disked, gpu: gpued.gpu };
    const full = within(
      render(<MachineComponent jobs={jobs} machine={FORJA} step="full" usage={usage} />).container,
    ).getByRole('button');
    expect(full.textContent).toBe(
      'ConnectedForja de bu…CPU100%25%RAM32.0/32.0 GB12.0/32.0 GBGPU100%37%VRAM24.0/24.0 GB8.0/24.0 GBDisk100%92%99/21/299/22/2',
    );
    expect(
      Array.from(full.querySelectorAll('svg[viewBox="0 0 4 100"] rect:last-child')).map((bar) => [
        bar.getAttribute('class'),
        bar.getAttribute('height'),
      ]),
    ).toStrictEqual([
      ['fill-positive', '25'],
      ['fill-positive', '38'],
      ['fill-positive', '37'],
      ['fill-positive', '33'],
      ['fill-danger', '92'],
    ]);
    const diskless = within(
      render(<MachineComponent jobs={jobs} machine={FORJA} step="diskless" usage={usage} />)
        .container,
    ).getByRole('button');
    expect(diskless.textContent).toBe(
      'ConnectedCPU100%25%RAM32.0/32.0 GB12.0/32.0 GBGPU100%37%VRAM24.0/24.0 GB8.0/24.0 GB991992',
    );
  });

  test('[SHMCHC-BUS-U29] without a GPU, neither the button nor the details show one', () => {
    document.documentElement.lang = 'en';
    const view = within(render(<MachineComponent usage={disked} />).container);
    const button = view.getByRole('button', { name: 'Machine usage' });
    expect(within(button).queryByText('GPU')).toBe(null);
    expect(within(button).queryByText('VRAM')).toBe(null);
    fireEvent.click(button);
    expect(view.queryByText('GPU')).toBe(null);
    expect(view.queryByText('GPU memory')).toBe(null);
  });

  test('[SHMCHC-BUS-U30] a machine whose usage did not read shows the dash for the CPU and the memory only, with no GPU', () => {
    document.documentElement.lang = 'en';
    const view = within(render(<MachineComponent running={null} usage={null} />).container);
    expect(view.getByRole('button', { name: 'Machine usage' }).textContent).toBe('CPU–RAM–');
  });
});
