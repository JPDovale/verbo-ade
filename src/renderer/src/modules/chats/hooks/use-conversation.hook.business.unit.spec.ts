import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useConversation } from './use-conversation.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/**
 * A ponte de verdade, com o processo principal respondendo por canal (cada resposta vem de uma
 * função, para que o `send` possa ficar segurado) e anotando cada chamada.
 */
function mainAnswering(answers: Record<string, () => unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]?.());
  });
  return calls;
}

const chat = {
  id: 'ola',
  title: 'Olá',
  runtime: {
    provider: 'codex',
    model: 'gpt-6.2-sol',
    reasoningEffort: 'high',
    approvalPolicy: 'on-request',
    sandbox: 'workspace-write',
  },
  createdAt: '2026-11-26T10:00:00.000Z',
} as const;
const asked = { type: 'user', at: '2026-11-26T10:00:01.000Z', text: 'Oi', images: [] } as const;
const replied = { type: 'text', at: '2026-11-26T10:00:02.000Z', text: 'Olá!' } as const;

/** Um `send` cuja resposta nunca chega (a conexão perdeu a resposta no caminho). */
function unanswered(): Promise<unknown> {
  return new Promise(() => {
    // Nunca responde.
  });
}

function historyOf(events: readonly unknown[], running = false): unknown {
  return ok({ chat, events, connection: 'codex-trabalho', running });
}

describe('useConversation', () => {
  test('[CHCNVK-BUS-U01] with no chat open, nothing is read', async () => {
    const calls = mainAnswering({});
    const { result } = renderHook((props: { id?: string }) => useConversation(props.id), {
      initialProps: {},
    });
    await act(() => Promise.resolve());
    expect(result.current.state).toStrictEqual({ status: 'idle' });
    expect(result.current.running).toBe(false);
    expect(calls).toStrictEqual([]);
  });

  test('[CHCNVK-BUS-U02] opening a chat loads its history and, not running, counts as seen', async () => {
    const calls = mainAnswering({ 'chats:history': () => historyOf([asked, replied]) });
    const { result } = renderHook(() => useConversation('ola'));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        history: { chat, events: [asked, replied], connection: 'codex-trabalho', running: false },
      }),
    );
    expect(calls).toStrictEqual([
      { channel: 'chats:history', input: { id: 'ola' } },
      { channel: 'chats:seen', input: { id: 'ola' } },
    ]);
  });

  test('[CHCNVK-BUS-U03] a history that could not be read becomes the failed state', async () => {
    const refused = { code: 'not-found', message: 'chats/ola/chat.md não existe.' };
    mainAnswering({ 'chats:history': () => fail(refused) });
    const { result } = renderHook(() => useConversation('ola'));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: refused }),
    );
  });

  test('[CHCNVK-BUS-U04] while a message is being sent, the history is read again and again, so each event shows up', async () => {
    const finish: ((value: unknown) => void)[] = [];
    const turn = new Promise((resolve) => {
      finish.push(resolve);
    });
    const answers: Record<string, () => unknown> = {
      'chats:history': () => historyOf([]),
      'chats:send': () => turn,
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useConversation('ola', 5));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    const sent = result.current.send({ text: 'Oi', images: [] });
    await waitFor(() => expect(result.current.running).toBe(true));
    answers['chats:history'] = () => historyOf([asked], true);
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        history: { chat, events: [asked], connection: 'codex-trabalho', running: true },
      }),
    );
    answers['chats:history'] = () => historyOf([asked, replied]);
    finish[0]?.(ok({ id: 'ola', ok: true }));
    expect(await act(() => sent)).toBe(undefined);
    expect(result.current.running).toBe(false);
    expect(result.current.state).toStrictEqual({
      status: 'ready',
      history: { chat, events: [asked, replied], connection: 'codex-trabalho', running: false },
    });
    expect(calls.filter((call) => call.channel === 'chats:send')).toStrictEqual([
      { channel: 'chats:send', input: { id: 'ola', text: 'Oi', images: [] } },
    ]);
  });

  test('[CHCNVK-BUS-U05] a refused message hands back the error; a message can go to another chat; with none, nothing is sent', async () => {
    const refused = { code: 'busy', message: 'Já há um turno rodando.' };
    const calls = mainAnswering({
      'chats:history': () => historyOf([]),
      'chats:send': () => fail(refused),
    });
    const { result } = renderHook((props: { id?: string }) => useConversation(props.id), {
      initialProps: {},
    });
    expect(await act(() => result.current.send({ text: 'Oi', images: [] }))).toStrictEqual({
      code: 'no-chat',
      message: 'Nenhum chat aberto.',
    });
    const image = { name: 'a.png', mediaType: 'image/png', data: 'iVBO' } as const;
    expect(
      await act(() => result.current.send({ text: '', images: [image] }, 'outro')),
    ).toStrictEqual(refused);
    expect(calls).toStrictEqual([
      { channel: 'chats:send', input: { id: 'outro', text: '', images: [image] } },
      { channel: 'chats:history', input: { id: 'outro' } },
    ]);
  });

  test('[CHCNVK-BUS-U06] a turn still running in the main process keeps the history fresh; stop interrupts it', async () => {
    const answers: Record<string, () => unknown> = {
      'chats:history': () => historyOf([asked], true),
      'chats:stop': () => ok({ id: 'ola', stopped: true }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useConversation('ola', 5));
    await waitFor(() => expect(result.current.running).toBe(true));
    answers['chats:history'] = () => historyOf([asked, replied]);
    await waitFor(() => expect(result.current.running).toBe(false));
    await act(() => result.current.stop());
    expect(calls.at(-1)).toStrictEqual({ channel: 'chats:stop', input: { id: 'ola' } });
    expect(calls.filter((call) => call.channel === 'chats:history').length).toBeGreaterThan(1);
  });

  test('[CHCNVK-BUS-U07] answering the request of the turn reaches the main process and reads the history again', async () => {
    const calls = mainAnswering({
      'chats:history': () => historyOf([asked], true),
      'chats:answer': () => ok({ id: 'ola', answered: true }),
    });
    const { result } = renderHook(() => useConversation('ola', 60_000));
    await waitFor(() => expect(result.current.running).toBe(true));
    const answer = { kind: 'permission', decision: 'allow' } as const;
    await act(() => result.current.answer('ask-1', answer));
    expect(calls).toStrictEqual([
      { channel: 'chats:history', input: { id: 'ola' } },
      { channel: 'chats:answer', input: { id: 'ola', ask: 'ask-1', answer } },
      { channel: 'chats:history', input: { id: 'ola' } },
    ]);
  });

  test('[CHCNVK-BUS-U08] the window that switches to another chat does not inherit the message still being sent', async () => {
    mainAnswering({
      'chats:history': () => historyOf([]),
      'chats:send': unanswered,
    });
    const { result, rerender } = renderHook(
      (props: { id: string }) => useConversation(props.id, 5),
      { initialProps: { id: 'ola' } },
    );
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    void result.current.send({ text: 'Oi', images: [] });
    await waitFor(() => expect(result.current.running).toBe(true));
    rerender({ id: 'outro' });
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(result.current.running).toBe(false);
  });

  test('[CHCNVK-BUS-U09] a turn the history shows finished frees the chat even if the answer to the send never arrives', async () => {
    const ended = { type: 'end', at: '2026-11-26T10:00:03.000Z', ok: true } as const;
    const answers: Record<string, () => unknown> = {
      'chats:history': () => historyOf([]),
      'chats:send': unanswered,
    };
    mainAnswering(answers);
    const { result } = renderHook(() => useConversation('ola', 5));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    void result.current.send({ text: 'Oi', images: [] });
    await waitFor(() => expect(result.current.running).toBe(true));
    answers['chats:history'] = () => historyOf([asked], true);
    await waitFor(() =>
      expect(result.current.state.status === 'ready' && result.current.state.history.running).toBe(
        true,
      ),
    );
    answers['chats:history'] = () => historyOf([asked, replied, ended]);
    await waitFor(() => expect(result.current.running).toBe(false));
  });

  test('[CHCNVK-BUS-U90] a chat the person is not watching (a hidden tab, the app in the background) is not counted as seen until they watch it', async () => {
    const calls = mainAnswering({ 'chats:history': () => historyOf([asked, replied]) });
    const { result, rerender } = renderHook(
      (props: { watching: boolean }) => useConversation('ola', undefined, false, props.watching),
      { initialProps: { watching: false } },
    );
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(calls).toStrictEqual([{ channel: 'chats:history', input: { id: 'ola' } }]);
    rerender({ watching: true });
    await waitFor(() =>
      expect(calls).toStrictEqual([
        { channel: 'chats:history', input: { id: 'ola' } },
        { channel: 'chats:seen', input: { id: 'ola' } },
      ]),
    );
  });
});
