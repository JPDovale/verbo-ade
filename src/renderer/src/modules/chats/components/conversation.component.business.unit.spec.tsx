import { act, fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { ConversationComponent } from './conversation.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    ScriptedMock.answering((channel, input) => {
      calls.push({ channel, input });
      return Promise.resolve({ ...HARNESSES, ...answers }[channel]);
    }),
  );
  return calls;
}

const at = '2026-11-26T10:00:00.000Z';
const events: ChatEvent[] = [
  { type: 'user', at, text: 'Liste a pasta', images: [] },
  { type: 'reasoning', at, text: 'Vou rodar ls.' },
  { type: 'tool', at, call: 'c1', name: 'Bash', input: 'ls' },
  { type: 'result', at, call: 'c1', ok: true, summary: 'Saiu com 0.' },
  { type: 'text', at, text: 'A pasta está vazia.' },
  { type: 'error', at, message: 'A conta saiu.' },
  { type: 'end', at, ok: false },
];

/** Os harnesses como os adapters se declaram, que a interface pede ao servidor. */
const HARNESSES: Record<string, unknown> = {
  'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
};

/** Os harnesses chegam do servidor (uma volta da fila de tarefas). */
async function settled(): Promise<void> {
  await act(() => Promise.resolve());
}

describe('ConversationComponent', () => {
  test('[CHCONC-BUS-U01] shows the history in order (the answer in Markdown, a tool closed in one line), and not the end of a turn', () => {
    document.documentElement.lang = 'en';
    mainAnswering({});
    const { container } = render(
      <ConversationComponent chat="ola" events={events} running={false} />,
    );
    expect(container.textContent).toBe(
      'Liste a pastaThoughtVou rodar ls.BashlsA pasta está vazia.A conta saiu.',
    );
    const view = within(container);
    expect(view.getByText('A pasta está vazia.').tagName).toBe('P');
    expect(view.getByText('Liste a pasta').className).toBe(
      'text-sm break-words select-text whitespace-pre-wrap max-w-2xl self-end rounded-xl bg-surface px-3 py-2 text-text',
    );
    // O raciocínio gravado vem fechado num quadro, só com o começo dele.
    expect(view.getByText('Vou rodar ls.').className).toBe(
      'min-w-0 flex-1 truncate text-xs text-faint',
    );
    expect(view.getByRole('button', { name: /Thought/ }).getAttribute('aria-expanded')).toBe(
      'false',
    );
    expect(view.getByText('A conta saiu.').className).toBe(
      'text-sm break-words select-text whitespace-pre-wrap text-danger',
    );
  });

  test('[CHCONC-BUS-U02] while running, says the assistant is working; a result with no tool shows alone', () => {
    mainAnswering({});
    const { container } = render(
      <ConversationComponent
        chat="ola"
        events={[{ type: 'result', at, call: 'perdido', ok: false, summary: 'Falhou.' }]}
        running
      />,
    );
    expect(container.textContent).toBe('Falhou.Working…');
    expect(within(container).getByText('Falhou.').className).toBe('text-xs text-danger');
  });

  test('[CHCONC-BUS-U03] the images of a message and of the assistant are read from the chat folder', async () => {
    const calls = mainAnswering({
      'chats:file': ok({ kind: 'image', mediaType: 'image/png', data: 'iVBO' }),
    });
    const { container } = render(
      <ConversationComponent
        chat="ola"
        events={[
          { type: 'user', at, text: '', images: ['attachments/a.png'] },
          { type: 'image', at, path: 'attachments/b.png' },
        ]}
        running={false}
      />,
    );
    const images = await within(container).findAllByRole('img');
    expect(images.map((image) => image.getAttribute('alt'))).toStrictEqual(['a.png', 'b.png']);
    expect(calls).toStrictEqual([
      { channel: 'chats:file', input: { id: 'ola', path: 'attachments/a.png' } },
      { channel: 'chats:file', input: { id: 'ola', path: 'attachments/b.png' } },
    ]);
  });

  test('[CHCONC-BUS-U04] tools in a row become one item with how many ran; opened, each tool in its own line', () => {
    mainAnswering({});
    const { container } = render(
      <ConversationComponent
        chat="ola"
        events={[
          { type: 'tool', at, call: 'a', name: 'Bash', input: 'ls' },
          { type: 'result', at, call: 'a', ok: true, summary: 'ok' },
          { type: 'tool', at, call: 'b', name: 'Read', input: 'a.txt' },
          { type: 'result', at, call: 'b', ok: true, summary: 'ok' },
          { type: 'tool', at, call: 'c', name: 'Grep', input: 'verbo' },
          { type: 'text', at, text: 'Pronto.' },
          { type: 'tool', at, call: 'd', name: 'Bash', input: 'pwd' },
        ]}
        running={false}
      />,
    );
    const view = within(container);
    const group = view.getByRole('button', { name: 'Running 3 commands…' });
    expect(group.getAttribute('aria-expanded')).toBe('false');
    expect(view.queryByRole('button', { name: 'Read' })).toBe(null);
    fireEvent.click(group);
    expect(
      view.getAllByRole('button', { name: /^(?:Bash|Read|Grep)$/ }).map((line) => line.textContent),
    ).toStrictEqual(['Bashls', 'Reada.txt', 'Grepverbo', 'Bashpwd']);
    expect(container.textContent).toBe('Running 3 commands…BashlsReada.txtGrepverboPronto.Bashpwd');
  });

  test('[CHCONC-BUS-U05] the text arriving appears little by little, until all of it is there', async () => {
    mainAnswering({});
    const { container } = render(
      <ConversationComponent
        arriving={{ kind: 'text', text: 'Uma resposta que chega aos poucos.' }}
        chat="ola"
        events={[]}
        running
      />,
    );
    expect(container.textContent).toBe('Working…');
    expect((await within(container).findByText('Uma resposta que chega aos poucos.')).tagName).toBe(
      'P',
    );
  });

  test('[CHCONC-BUS-U06] an image of the chat folder in the answer is read from the chat', async () => {
    const calls = mainAnswering({
      'chats:file': ok({ kind: 'image', mediaType: 'image/png', data: 'iVBO' }),
    });
    const { container } = render(
      <ConversationComponent
        chat="ola"
        events={[{ type: 'text', at, text: 'Veja ![foto](attachments/t1.png)' }]}
        running={false}
      />,
    );
    expect((await within(container).findByRole('img')).getAttribute('src')).toBe(
      'data:image/png;base64,iVBO',
    );
    expect(calls).toStrictEqual([
      { channel: 'chats:file', input: { id: 'ola', path: 'attachments/t1.png' } },
    ]);
  });

  test('[CHCONC-BUS-U07] a change of how the chat runs is a line that divides the conversation', async () => {
    mainAnswering({});
    const runtime = {
      provider: 'codex' as const,
      model: 'gpt-6-luna',
      reasoningEffort: 'low' as const,
      approvalPolicy: 'never' as const,
      sandbox: 'read-only' as const,
    };
    const { container } = render(
      <ConversationComponent
        chat="ola"
        events={[
          { type: 'user', at, text: 'Oi', images: [] },
          { type: 'retarget', at, from: runtime, to: { ...runtime, sandbox: 'workspace-write' } },
        ]}
        running={false}
      />,
    );
    await settled();
    expect(within(container).getAllByRole('separator')[0]?.parentElement?.textContent).toBe(
      'Sandbox: Read only → Write in the folder',
    );
  });

  test('[CHCONC-BUS-U08] a turn resumed after the server restarted is a line that divides the conversation', async () => {
    mainAnswering({});
    document.documentElement.lang = '';
    const { container } = render(
      <ConversationComponent
        chat="ola"
        events={[
          { type: 'user', at, text: 'Oi', images: [] },
          { type: 'resume', at },
          { type: 'text', at, text: 'Continuando.' },
        ]}
        running={false}
      />,
    );
    expect(
      within(container)
        .getAllByRole('separator')
        .map((line) => line.parentElement?.textContent),
    ).toStrictEqual(['Resumed after the server restarted', 'Resumed after the server restarted']);
    document.documentElement.lang = 'pt';
    await waitFor(() =>
      expect(within(container).getAllByRole('separator')[0]?.parentElement?.textContent).toBe(
        'Retomado depois que o servidor reiniciou',
      ),
    );
    document.documentElement.lang = 'en';
  });

  test('[CHCONC-BUS-U90] commands stay in one group across empty thinking, usage and pictures, which come after it', () => {
    document.documentElement.lang = 'en';
    mainAnswering({ 'chats:file': ok({ kind: 'image', mediaType: 'image/png', data: 'AAAA' }) });
    const { container } = render(
      <ConversationComponent
        chat="ola"
        events={[
          { type: 'tool', at, call: 'a', name: 'Bash', input: 'ls' },
          { type: 'reasoning', at, text: '' },
          { type: 'image', at, path: 'attachments/a.png' },
          { type: 'usage', at, used: 10 },
          { type: 'text', at, text: '  ' },
          { type: 'tool', at, call: 'b', name: 'Bash', input: 'pwd' },
        ]}
        running={false}
      />,
    );
    expect(within(container).getAllByRole('button')).toHaveLength(1);
    expect(within(container).getByRole('button').getAttribute('aria-label')).toBe(
      'Running 2 commands…',
    );
  });

  test('[CHCONC-BUS-U09] the text that closes a turn has the button to copy it, as it came, and says it copied; the texts in the middle, and the last one while the turn runs, do not; each message of the person has its own', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({});
    const copied: string[] = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (text: string) => Promise.resolve(void copied.push(text)) },
    });
    const turns: ChatEvent[] = [
      { type: 'user', at, text: 'Resuma', images: [] },
      { type: 'text', at, text: 'Vou ler.' },
      { type: 'tool', at, call: 'c1', name: 'Read', input: 'a.md' },
      { type: 'text', at, text: '**Pronto**: tudo certo.' },
      { type: 'end', at, ok: true },
      { type: 'user', at, text: 'E agora?', images: [] },
      { type: 'text', at, text: 'Ainda lendo.' },
    ];
    const { container, rerender } = render(
      <ConversationComponent chat="ola" events={turns} running />,
    );
    const view = within(container);
    expect(view.getAllByRole('button', { name: 'Copy the answer' })).toHaveLength(1);
    fireEvent.click(view.getByRole('button', { name: 'Copy the answer' }));
    await view.findByRole('button', { name: 'Copied' });
    expect(copied).toStrictEqual(['**Pronto**: tudo certo.']);
    rerender(<ConversationComponent chat="ola" events={turns} running={false} />);
    expect(view.getAllByRole('button', { name: /^Copy the answer|^Copied/ })).toHaveLength(2);
    const messages = view.getAllByRole('button', { name: 'Copy the message' });
    expect(messages).toHaveLength(2);
    fireEvent.click(messages.at(-1) ?? container);
    await view.findAllByRole('button', { name: 'Copied' });
    expect(copied).toStrictEqual(['**Pronto**: tudo certo.', 'E agora?']);
  });

  test('[CHCONC-BUS-U10] a subagents call stands alone, as process lines, and splits the commands around it instead of joining them', () => {
    document.documentElement.lang = 'en';
    mainAnswering({});
    const input = '{"subagents":[{"label":"um","task":"Faça um"}]}';
    const { container } = render(
      <ConversationComponent
        chat="ola"
        events={[
          { type: 'tool', at, call: 'c1', name: 'Bash', input: 'ls' },
          { type: 'tool', at, call: 'c2', name: 'mcp__verbo__run_subagents', input },
          { type: 'tool', at, call: 'c3', name: 'Bash', input: 'pwd' },
        ]}
        running={false}
      />,
    );
    expect(
      within(container)
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label')),
    ).toStrictEqual(['Bash', 'um – not started', 'Bash']);
  });

  test('[CHCONC-BUS-U11] a long history mounts only its last stretches, with the earlier ones waiting above for the reader to scroll up', () => {
    document.documentElement.lang = 'en';
    mainAnswering({});
    const long: ChatEvent[] = Array.from({ length: 25 }, (_, index) => ({
      type: 'user',
      at,
      text: `mensagem ${String(index + 1)}`,
      images: [],
    }));
    const { container } = render(
      <ConversationComponent chat="longo" events={long} running={false} />,
    );
    const view = within(container);
    expect(view.queryByText('mensagem 5')).toBe(null);
    expect(view.getByText('mensagem 6').textContent).toBe('mensagem 6');
    expect(view.getByText('mensagem 25').textContent).toBe('mensagem 25');
    expect(container.querySelectorAll('div[aria-hidden="true"].h-px').length).toBe(1);
  });

  test('[CHCONC-BUS-U12] drawn again with the same events (another window opened beside it), the conversation is not redone; for another chat, it is', () => {
    document.documentElement.lang = 'en';
    mainAnswering({});
    const read: PropertyKey[] = [];
    const watched = new Proxy(events, {
      get: (target, key) => {
        read.push(key);
        return Reflect.get(target, key);
      },
    });
    const { container, rerender } = render(
      <ConversationComponent chat="ola" events={watched} running={false} />,
    );
    const drawn = read.length;
    rerender(<ConversationComponent chat="ola" events={watched} running={false} />);
    expect(read.length).toBe(drawn);
    rerender(<ConversationComponent chat="outro" events={watched} running={false} />);
    expect(read.length).toBe(drawn * 2);
    expect(within(container).getByText('A pasta está vazia.').textContent).toBe(
      'A pasta está vazia.',
    );
  });

  test('[CHCONC-BUS-U13] in the same chat, an event that arrives and a turn that starts are drawn: what changed is never left behind', () => {
    document.documentElement.lang = 'en';
    mainAnswering({});
    const { container, rerender } = render(
      <ConversationComponent chat="ola" events={events} running={false} />,
    );
    const view = within(container);
    expect(view.queryByText('Chegou mais um.')).toBe(null);
    const arrived: ChatEvent[] = [...events, { type: 'text', at, text: 'Chegou mais um.' }];
    rerender(<ConversationComponent chat="ola" events={arrived} running={false} />);
    expect(view.getByText('Chegou mais um.').textContent).toBe('Chegou mais um.');
    expect(view.queryByText('Working…')).toBe(null);
    rerender(<ConversationComponent chat="ola" events={arrived} running />);
    expect(view.getByText('Working…').textContent).toBe('Working…');
  });

  test('[CHCONC-BUS-U14] a background_start call stands alone, as the line of the command in background with how it is now; reading its output stays a common command', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'commands:background': ok({
        commands: [
          {
            id: 'bg-1a2b',
            chat: 'ola',
            command: 'pnpm dev',
            cwd: '/home/ana/loja',
            startedAt: at,
            status: 'running',
            code: null,
          },
        ],
      }),
      'chats:list': ok({ chats: [{ id: 'ola', title: 'Olá', createdAt: at }], invalid: [] }),
    });
    const { container } = render(
      <ConversationComponent
        chat="ola"
        events={[
          { type: 'tool', at, call: 'c1', name: 'Bash', input: 'ls' },
          {
            type: 'tool',
            at,
            call: 'c2',
            name: 'mcp__verbo__background_start',
            input: '{"command":"pnpm dev"}',
          },
          {
            type: 'result',
            at,
            call: 'c2',
            ok: true,
            summary: 'Comando em background bg-1a2b: running\nComando: pnpm dev',
          },
          { type: 'tool', at, call: 'c3', name: 'mcp__verbo__background_output', input: '{}' },
        ]}
        running={false}
      />,
    );
    const view = within(container);
    await view.findByText('pnpm dev · chat Olá');
    await view.findByText('Running');
    expect(container.textContent).toBe(
      'BashlsIn backgroundpnpm dev · chat OláRunningStopmcp__verbo__background_output{}',
    );
    expect(view.getByRole('button', { name: 'Stop' }).textContent).toBe('Stop');
  });
});
