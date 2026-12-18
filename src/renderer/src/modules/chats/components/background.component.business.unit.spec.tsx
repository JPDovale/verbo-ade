import { act, cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { commandsEvents } from '../../../../../shared/contracts/commands.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import type { BackgroundCommand } from '../../../../../shared/schemas/command.schema';
import type { MachineView } from '../../../../../shared/schemas/remote.schema';
import { BackgroundComponent } from './background.component';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo por canal (mudável) e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel, input) => {
      calls.push({ channel, input });
      return Promise.resolve(answers[channel]);
    },
    bus.subscribe,
  );
  return calls;
}

const at = '2026-12-17T10:00:00.000Z';
type ToolEvent = Extract<ChatEvent, { type: 'tool' }>;
type ResultEvent = Extract<ChatEvent, { type: 'result' }>;

/** A chamada da `background_start` que o agente fez, para rodar o dev server. */
const tool: ToolEvent = {
  type: 'tool',
  at,
  call: 'c1',
  name: 'mcp__verbo__background_start',
  input: '{"command":"pnpm dev"}',
};

function result(summary: string, done = true): ResultEvent {
  return { type: 'result', at, call: 'c1', ok: done, summary };
}

/** O que a ferramenta respondeu ao iniciar o comando. */
const started = result(
  'Comando em background bg-1a2b: running\nComando: pnpm dev\nPasta: /home/ana/loja',
);

/** O comando na lista do chat, rodando. */
const dev: BackgroundCommand = {
  id: 'bg-1a2b',
  chat: 'loja',
  command: 'pnpm dev',
  cwd: '/home/ana/loja',
  startedAt: at,
  status: 'running',
  code: null,
};

/** A máquina em foco, a do servidor do chat. */
const notebook: MachineView = {
  id: 'local',
  name: 'notebook',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server: { id: 'srv-1', name: 'notebook', version: '0.0.9', build: 'abc' },
  usage: null,
  focused: true,
};

/** O servidor com o chat, a máquina em foco e a lista dos comandos em background dele. */
function answering(commands: readonly BackgroundCommand[]): Record<string, unknown> {
  return {
    'commands:background': ok({ commands }),
    'remotes:overview': ok({ machines: [notebook] }),
    'chats:list': ok({ chats: [{ id: 'loja', title: 'Loja', createdAt: at }], invalid: [] }),
    'commands:halt': ok({ ...dev, status: 'stopped', stoppedBy: 'person', endedAt: at }),
  };
}

/** O que a faixa diz, depois que a lista, a máquina e o chat chegaram. */
async function shownWith(state: string, done: ResultEvent = started): Promise<HTMLElement> {
  const { container } = render(<BackgroundComponent chat="loja" result={done} tool={tool} />);
  await within(container).findByText(state);
  await within(container).findByText('pnpm dev · máquina notebook · chat Loja');
  return container;
}

describe('BackgroundComponent', () => {
  test('[BACK4-BUS-U01] a running command: the command, the machine, the chat, Running in the accent, and the button to stop it', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering(answering([dev]));
    const container = await shownWith('Rodando');
    expect(container.textContent).toBe(
      'Em backgroundpnpm dev · máquina notebook · chat LojaRodandoParar',
    );
    expect(within(container).getByText('Rodando').className).toBe(
      'shrink-0 text-xs font-medium text-accent',
    );
    expect(within(container).getAllByRole('button').length).toBe(1);
  });

  test('[BACK4-BUS-U02] pressing Stop asks the server to halt the command by its id', async () => {
    document.documentElement.lang = 'pt';
    const calls = mainAnswering(answering([dev]));
    const container = await shownWith('Rodando');
    fireEvent.click(within(container).getByRole('button', { name: 'Parar' }));
    await waitFor(() =>
      expect(calls.filter((call) => call.channel === 'commands:halt')).toStrictEqual([
        { channel: 'commands:halt', input: { id: 'bg-1a2b' } },
      ]),
    );
  });

  test('[BACK4-BUS-U03] when the server says the command of the chat was stopped, the line says so and the button goes away', async () => {
    document.documentElement.lang = 'pt';
    const answers = answering([dev]);
    mainAnswering(answers);
    const container = await shownWith('Rodando');
    answers['commands:background'] = ok({
      commands: [{ ...dev, status: 'stopped', stoppedBy: 'person', endedAt: at }],
    });
    act(() => bus.emit(commandsEvents.background.channel, { chat: 'loja' }));
    await within(container).findByText('Parado por você');
    expect(within(container).queryAllByRole('button').length).toBe(0);
  });

  test('[BACK4-BUS-U04] a command that exited with 0 says Exited (code 0) in the positive, with no button', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering(answering([{ ...dev, status: 'exited', code: 0, endedAt: at }]));
    const container = await shownWith('Terminou (código 0)');
    expect(container.textContent).toBe(
      'Em backgroundpnpm dev · máquina notebook · chat LojaTerminou (código 0)',
    );
    expect(within(container).getByText('Terminou (código 0)').className).toBe(
      'shrink-0 text-xs font-medium text-positive',
    );
    expect(within(container).queryAllByRole('button').length).toBe(0);
  });

  test('[BACK4-BUS-U05] a command that exited with another code says the code in the danger', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering(answering([{ ...dev, status: 'exited', code: 3, endedAt: at }]));
    const container = await shownWith('Terminou (código 3)');
    expect(within(container).getByText('Terminou (código 3)').className).toBe(
      'shrink-0 text-xs font-medium text-danger',
    );
    expect(within(container).queryAllByRole('button').length).toBe(0);
  });

  test('[BACK4-BUS-U06] a command killed by a signal, with no code, says it ended by a signal, in the danger', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering(answering([{ ...dev, status: 'exited', code: null, endedAt: at }]));
    const container = await shownWith('Encerrado por um sinal');
    expect(within(container).getByText('Encerrado por um sinal').className).toBe(
      'shrink-0 text-xs font-medium text-danger',
    );
    expect(within(container).queryAllByRole('button').length).toBe(0);
  });

  test('[BACK4-BUS-U07] a command the person stopped says Stopped by you, faint', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering(
      answering([{ ...dev, status: 'stopped', stoppedBy: 'person', code: null, endedAt: at }]),
    );
    const container = await shownWith('Parado por você');
    expect(within(container).getByText('Parado por você').className).toBe(
      'shrink-0 text-xs font-medium text-faint',
    );
    expect(within(container).queryAllByRole('button').length).toBe(0);
  });

  test('[BACK4-BUS-U08] a command the agent stopped says Stopped by the agent, faint', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering(
      answering([{ ...dev, status: 'stopped', stoppedBy: 'agent', code: null, endedAt: at }]),
    );
    const container = await shownWith('Parado pelo agente');
    expect(within(container).getByText('Parado pelo agente').className).toBe(
      'shrink-0 text-xs font-medium text-faint',
    );
    expect(within(container).queryAllByRole('button').length).toBe(0);
  });

  test('[BACK4-BUS-U09] a command that is not in the list (the server restarted) is no longer on this machine, with the command the agent asked for', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering(answering([{ ...dev, id: 'bg-9999', command: 'pnpm build' }]));
    const container = await shownWith('Não está mais nesta máquina');
    expect(container.textContent).toBe(
      'Em backgroundpnpm dev · máquina notebook · chat LojaNão está mais nesta máquina',
    );
    expect(within(container).getByText('Não está mais nesta máquina').className).toBe(
      'shrink-0 text-xs font-medium text-faint',
    );
    expect(within(container).queryAllByRole('button').length).toBe(0);
  });

  test('[BACK4-BUS-U10] before the tool answers, the line says it is starting, with the command, and spins', () => {
    document.documentElement.lang = 'pt';
    mainAnswering(answering([]));
    const { container } = render(
      <BackgroundComponent chat="loja" result={undefined} tool={tool} />,
    );
    expect(container.textContent).toBe('Iniciando em backgroundpnpm dev');
    expect(container.querySelectorAll('[data-icon="loading"]').length).toBe(1);
    expect(within(container).queryAllByRole('button').length).toBe(0);
  });

  test('[BACK4-BUS-U11] a start that failed shows what the tool said, as failed, with no button', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering(answering([]));
    const { container } = render(
      <BackgroundComponent
        chat="loja"
        result={result('Já há 8 comandos em background nesta máquina.', false)}
        tool={tool}
      />,
    );
    await act(() => Promise.resolve());
    expect(container.textContent).toBe(
      'Em backgroundJá há 8 comandos em background nesta máquina.Falhou',
    );
    expect(within(container).getByText('Falhou').className).toBe(
      'shrink-0 text-xs font-medium text-danger',
    );
    expect(within(container).queryAllByRole('button').length).toBe(0);
  });

  test('[BACK4-BUS-U12] in English, with no one telling the machines and an untitled chat, the line has no machine and names the chat as untitled', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      ...answering([dev]),
      'remotes:overview': fail({ code: 'not-found', message: 'Sem máquinas.' }),
      'chats:list': ok({ chats: [{ id: 'loja', title: ' ', createdAt: at }], invalid: [] }),
    });
    const { container } = render(<BackgroundComponent chat="loja" result={started} tool={tool} />);
    await within(container).findByText('pnpm dev · chat Untitled chat');
    expect(container.textContent).toBe('In backgroundpnpm dev · chat Untitled chatRunningStop');
  });

  test('[BACK4-BUS-U13] while the list of the chat has not come, the line spins and offers no button', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering({ ...answering([dev]), 'commands:background': new Promise(() => {}) });
    const { container } = render(<BackgroundComponent chat="loja" result={started} tool={tool} />);
    await within(container).findByText('pnpm dev · máquina notebook · chat Loja');
    expect(container.querySelectorAll('[data-icon="loading"]').length).toBe(1);
    expect(within(container).queryAllByRole('button').length).toBe(0);
  });
});
