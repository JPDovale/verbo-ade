import { act, cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { machineEvents } from '../../../../../shared/contracts/machine.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { MachineComponent } from './machine.component';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo por canal (pelo que recebe) e anotando cada chamada. */
function mainAnswering(answers: Record<string, (input: unknown) => unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel, input) => {
      calls.push({ channel, input });
      return Promise.resolve(answers[channel]?.(input));
    },
    bus.subscribe,
  );
  return calls;
}

/** O `machine:limit` devolve o que recebeu. */
const echo = (input: unknown): unknown => ok(input);

/**
 * O `machine:limit` que só responde (com o que recebeu) quando a spec solta: cada gravação pedida
 * deixa em `held` como soltar a resposta dela.
 */
function holding(held: (() => void)[]) {
  return (input: unknown): Promise<unknown> =>
    new Promise((answer) => {
      held.push(() => answer(ok(input)));
    });
}

/** Os limites gravados nesta máquina: os testes com teto, os sandboxes sem, os comandos com teto. */
const limits = { tests: 2, sandboxes: null, commands: 8 };

/** A frase do topo da página, em inglês. */
const INTRO = 'How many jobs run at the same time on this machine, adding up every project';

/** O nome e a frase da linha dos comandos em background, em inglês. */
const BACKGROUND =
  'Background commandsThose the agents leave running in background, adding up every chat and project, outside the command queue. Default: 8.';

/** As opções da lista aberta, como quem usa o app as vê: o texto e se é a escolhida. */
function optionsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('button[aria-pressed]')).map((option) => ({
    text: option.textContent,
    chosen: option.getAttribute('aria-pressed'),
  }));
}

/** As gravações pedidas, com o que cada uma levou. */
function savesOf(calls: readonly Call[]): Call[] {
  return calls.filter((call) => call.channel === 'machine:limit');
}

describe('MachineComponent', () => {
  test('[STMACH-BUS-U01] loads the limits and shows each one, an empty one as No limit, and offers no limit and the numbers', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({ 'machine:limits': () => ok(limits), 'machine:limit': echo });
    const { container } = render(<MachineComponent />);
    expect(container.textContent).toBe('Loading…');
    const view = within(container);
    await view.findByText(INTRO);
    expect(container.textContent).toBe(
      `${INTRO}Test runsHow many run together; the others wait in line.2Sandboxes upHow many stay up together; the others wait.No limitQueued commandsThose that match the queue of each project.8`,
    );
    fireEvent.click(view.getByRole('button', { name: 'Queued commands' }));
    expect(optionsOf(container)).toStrictEqual([
      { text: 'No limit', chosen: 'false' },
      { text: '1', chosen: 'false' },
      { text: '2', chosen: 'false' },
      { text: '4', chosen: 'false' },
      { text: '8', chosen: 'true' },
      { text: '16', chosen: 'false' },
      { text: '32', chosen: 'false' },
      { text: '64', chosen: 'false' },
    ]);
    expect(calls).toStrictEqual([{ channel: 'machine:limits', input: {} }]);
  });

  test('[STMACH-BUS-U02] choosing No limit saves null for that limit, with the other two as they were', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({ 'machine:limits': () => ok(limits), 'machine:limit': echo });
    const { container } = render(<MachineComponent />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Test runs' }));
    fireEvent.click(view.getByRole('button', { name: 'No limit' }));
    await waitFor(() =>
      expect(savesOf(calls)).toStrictEqual([
        { channel: 'machine:limit', input: { tests: null, sandboxes: null, commands: 8 } },
      ]),
    );
    await waitFor(() =>
      expect(container.textContent).toBe(
        `${INTRO}Test runsHow many run together; the others wait in line.No limitSandboxes upHow many stay up together; the others wait.No limitQueued commandsThose that match the queue of each project.8`,
      ),
    );
  });

  test('[STMACH-BUS-U03] choosing a number saves it for that limit, with the other two as they were, and shows it', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({ 'machine:limits': () => ok(limits), 'machine:limit': echo });
    const { container } = render(<MachineComponent />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Sandboxes up' }));
    expect(optionsOf(container)).toStrictEqual([
      { text: 'No limit', chosen: 'true' },
      { text: '1', chosen: 'false' },
      { text: '2', chosen: 'false' },
      { text: '3', chosen: 'false' },
      { text: '4', chosen: 'false' },
      { text: '6', chosen: 'false' },
      { text: '8', chosen: 'false' },
    ]);
    fireEvent.click(view.getByRole('button', { name: '4' }));
    await waitFor(() =>
      expect(savesOf(calls)).toStrictEqual([
        { channel: 'machine:limit', input: { tests: 2, sandboxes: 4, commands: 8 } },
      ]),
    );
    await waitFor(() =>
      expect(container.textContent).toBe(
        `${INTRO}Test runsHow many run together; the others wait in line.2Sandboxes upHow many stay up together; the others wait.4Queued commandsThose that match the queue of each project.8`,
      ),
    );
    expect(optionsOf(container)).toStrictEqual([]);
  });

  test('[STMACH-BUS-U04] is read again when the server says the limits of the machine changed, and shows the new ones', async () => {
    document.documentElement.lang = 'en';
    const read: Record<string, unknown> = { limits };
    const calls = mainAnswering({ 'machine:limits': () => ok(read['limits']) });
    const { container } = render(<MachineComponent />);
    await within(container).findByText(INTRO);
    read['limits'] = { tests: null, sandboxes: 3, commands: 16 };
    act(() => bus.emit(machineEvents.changed.channel, {}));
    await waitFor(() =>
      expect(container.textContent).toBe(
        `${INTRO}Test runsHow many run together; the others wait in line.No limitSandboxes upHow many stay up together; the others wait.3Queued commandsThose that match the queue of each project.16`,
      ),
    );
    expect(calls.map((call) => call.channel)).toStrictEqual(['machine:limits', 'machine:limits']);
  });

  test('[STMACH-BUS-U05] a save that fails shows its error below, and the limit stays as it was', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({
      'machine:limits': () => ok(limits),
      'machine:limit': () =>
        fail({ code: 'io-failed', message: 'Não deu para gravar o machine.yaml.' }),
    });
    const { container } = render(<MachineComponent />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Queued commands' }));
    fireEvent.click(view.getByRole('button', { name: '64' }));
    await waitFor(() =>
      expect(container.textContent).toBe(
        `${INTRO}Test runsHow many run together; the others wait in line.2Sandboxes upHow many stay up together; the others wait.No limitQueued commandsThose that match the queue of each project.8Não deu para gravar o machine.yaml.`,
      ),
    );
    expect(savesOf(calls)).toStrictEqual([
      { channel: 'machine:limit', input: { tests: 2, sandboxes: null, commands: 64 } },
    ]);
  });

  test('[STMACH-BUS-U06] in Portuguese, an empty limit is Sem limite, and a saved number off the list is offered in its place', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering({ 'machine:limits': () => ok({ tests: 5, sandboxes: null, commands: 3 }) });
    const { container } = render(<MachineComponent />);
    const view = within(container);
    const intro = 'Quantos trabalhos rodam ao mesmo tempo nesta máquina, somando todos os projetos';
    await view.findByText(intro);
    expect(container.textContent).toBe(
      `${intro}Execuções de testesQuantas rodam juntas; as outras esperam na fila.5Sandboxes no arQuantos ficam no ar juntos; os outros esperam.Sem limiteComandos da filaOs que casam com a fila de cada projeto.3`,
    );
    fireEvent.click(view.getByRole('button', { name: 'Execuções de testes' }));
    expect(optionsOf(container).map((option) => option.text)).toStrictEqual([
      'Sem limite',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '8',
    ]);
    document.documentElement.lang = 'en';
  });

  test('[STMACH-BUS-U07] limits that cannot be read show why, with nothing to choose', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'machine:limits': () => fail({ code: 'io-failed', message: 'O machine.yaml está quebrado.' }),
    });
    const { container } = render(<MachineComponent />);
    await within(container).findByText('O machine.yaml está quebrado.');
    expect(container.textContent).toBe('O machine.yaml está quebrado.');
    expect(container.querySelectorAll('button').length).toBe(0);
  });

  test('[STMACH-BUS-U08] changing tests and then sandboxes before the first answer keeps both: the saves go one after the other, each on the last choice', async () => {
    document.documentElement.lang = 'en';
    const held: (() => void)[] = [];
    const calls = mainAnswering({
      'machine:limits': () => ok(limits),
      'machine:limit': holding(held),
    });
    const { container } = render(<MachineComponent />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Test runs' }));
    fireEvent.click(view.getByRole('button', { name: '4' }));
    fireEvent.click(view.getByRole('button', { name: 'Sandboxes up' }));
    fireEvent.click(view.getByRole('button', { name: '2' }));
    await waitFor(() => expect(held).toHaveLength(1));
    act(() => held[0]?.());
    await waitFor(() => expect(held).toHaveLength(2));
    act(() => held[1]?.());
    await waitFor(() =>
      expect(container.textContent).toBe(
        `${INTRO}Test runsHow many run together; the others wait in line.4Sandboxes upHow many stay up together; the others wait.2Queued commandsThose that match the queue of each project.8`,
      ),
    );
    expect(savesOf(calls)).toStrictEqual([
      { channel: 'machine:limit', input: { tests: 4, sandboxes: null, commands: 8 } },
      { channel: 'machine:limit', input: { tests: 4, sandboxes: 2, commands: 8 } },
    ]);
  });

  test('[STMACH-BUS-U09] with the background commands from the server, a fourth line shows their limit, offering only numbers (never No limit), the saved one too when off the list', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({ 'machine:limits': () => ok({ ...limits, background: 12 }) });
    const { container } = render(<MachineComponent />);
    const view = within(container);
    await view.findByText(INTRO);
    expect(container.textContent).toBe(
      `${INTRO}Test runsHow many run together; the others wait in line.2Sandboxes upHow many stay up together; the others wait.No limitQueued commandsThose that match the queue of each project.8${BACKGROUND}12`,
    );
    fireEvent.click(view.getByRole('button', { name: 'Background commands' }));
    expect(optionsOf(container)).toStrictEqual([
      { text: '1', chosen: 'false' },
      { text: '2', chosen: 'false' },
      { text: '4', chosen: 'false' },
      { text: '8', chosen: 'false' },
      { text: '12', chosen: 'true' },
      { text: '16', chosen: 'false' },
      { text: '32', chosen: 'false' },
    ]);
  });

  test('[STMACH-BUS-U10] choosing a number of background commands saves it with the other limits as they were, and shows it', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({
      'machine:limits': () => ok({ ...limits, background: 8 }),
      'machine:limit': echo,
    });
    const { container } = render(<MachineComponent />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Background commands' }));
    fireEvent.click(view.getByRole('button', { name: '32' }));
    await waitFor(() =>
      expect(savesOf(calls)).toStrictEqual([
        {
          channel: 'machine:limit',
          input: { tests: 2, sandboxes: null, commands: 8, background: 32 },
        },
      ]),
    );
    await waitFor(() =>
      expect(container.textContent).toBe(
        `${INTRO}Test runsHow many run together; the others wait in line.2Sandboxes upHow many stay up together; the others wait.No limitQueued commandsThose that match the queue of each project.8${BACKGROUND}32`,
      ),
    );
  });

  test('[STMACH-BUS-U11] a server that does not send the background commands (an older one) has no fourth line', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({ 'machine:limits': () => ok(limits) });
    const { container } = render(<MachineComponent />);
    const view = within(container);
    await view.findByText(INTRO);
    expect(view.queryByRole('button', { name: 'Background commands' })).toBe(null);
    expect(container.querySelectorAll('button').length).toBe(3);
  });

  test('[STMACH-BUS-U12] in Portuguese, the fourth line is Comandos em background, with its sentence', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering({ 'machine:limits': () => ok({ ...limits, background: 8 }) });
    const { container } = render(<MachineComponent />);
    const view = within(container);
    const intro = 'Quantos trabalhos rodam ao mesmo tempo nesta máquina, somando todos os projetos';
    await view.findByText(intro);
    expect(container.textContent).toBe(
      `${intro}Execuções de testesQuantas rodam juntas; as outras esperam na fila.2Sandboxes no arQuantos ficam no ar juntos; os outros esperam.Sem limiteComandos da filaOs que casam com a fila de cada projeto.8Comandos em backgroundOs que os agentes deixam rodando em background, somando todos os chats e projetos, fora da fila de comandos. Padrão: 8.8`,
    );
    fireEvent.click(view.getByRole('button', { name: 'Comandos em background' }));
    expect(optionsOf(container).map((option) => option.text)).toStrictEqual([
      '1',
      '2',
      '4',
      '8',
      '16',
      '32',
    ]);
    document.documentElement.lang = 'en';
  });
});
