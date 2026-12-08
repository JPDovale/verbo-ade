import { act, fireEvent, render, renderHook, within } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { beforeEach, describe, expect, test } from 'vitest';
import type { Chat, ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { useHelpers, type Helpers } from '../hooks/use-helpers.hook';
import type { Status } from '../hooks/use-status.hook';
import { SubagentsComponent } from './subagents.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';

type ToolEvent = Extract<ChatEvent, { type: 'tool' }>;
type ResultEvent = Extract<ChatEvent, { type: 'result' }>;

const runtime: Chat['runtime'] = {
  provider: 'claude-code',
  model: 'claude-opus-5-5',
  effort: 'high',
  permissionMode: 'default',
  allowedTools: [],
  disallowedTools: [],
};

/** Um subagente que o chat `caller` abriu no segundo dado. */
function helper(id: string, label: string, second: number, caller = 'ola'): Chat {
  return {
    id,
    title: label,
    runtime,
    createdAt: `2026-11-26T10:00:${String(second).padStart(2, '0')}.000Z`,
    subagent: { caller, label },
  };
}

const call: ToolEvent = {
  type: 'tool',
  at: '2026-11-26T10:00:10.000Z',
  call: 'c1',
  name: 'mcp__verbo__run_subagents',
  input: JSON.stringify({
    subagents: [
      { label: 'um', task: 'Faça um' },
      { label: 'dois', task: 'Faça dois', provider: 'codex' },
    ],
  }),
};
const done: ResultEvent = {
  type: 'result',
  at: '2026-11-26T10:00:40.000Z',
  call: 'c1',
  ok: true,
  summary: 'ok',
};

/** A conversa que diz como achar e abrir os subagentes, com o estado de cada um. */
function inside(
  chats: readonly Chat[],
  statuses: Readonly<Record<string, Status>>,
  opened: string[],
): (props: { readonly children: ReactNode }) => ReactElement {
  const given: Helpers = {
    chats,
    statusOf: (chat) => statuses[chat.id] ?? 'read',
    open: (id) => void opened.push(id),
  };
  const Helping = renderHook(() => useHelpers()).result.current.Provider;
  return function Wrapper({ children }) {
    return <Helping value={given}>{children}</Helping>;
  };
}

/** O nome e os ícones de cada linha (o de subagente, o do estado e o de abrir). */
function lines(container: HTMLElement): string[] {
  return within(container)
    .getAllByRole('button')
    .map(
      (line) =>
        `${line.getAttribute('aria-label') ?? ''} [${[...line.querySelectorAll('[data-icon]')].map((icon) => icon.getAttribute('data-icon') ?? '').join(' ')}]`,
    );
}

/** O servidor responde os harnesses como os adapters se declaram. */
beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, ScriptedMock.answering());
});

/** Os harnesses chegam do servidor (uma volta da fila de tarefas). */
async function settled(): Promise<void> {
  await act(() => Promise.resolve());
}

describe('SubagentsComponent', () => {
  test('[SUBAGS-BUS-U01] each part is a line with the subagent icon, its model and effort, live: the one already working opens its chat beside; the one not started yet only shows', () => {
    document.documentElement.lang = 'en';
    const opened: string[] = [];
    const one = helper('parte-1', 'um', 12);
    const { container } = render(<SubagentsComponent chat="ola" result={undefined} tool={call} />, {
      wrapper: inside([one], { 'parte-1': 'working' }, opened),
    });
    expect(lines(container)).toStrictEqual([
      'um · claude-opus-5-5 – open beside [agents loading more]',
      'dois – not started [agents loading]',
    ]);
    fireEvent.click(within(container).getByRole('button', { name: /^um/ }));
    expect(opened).toStrictEqual(['parte-1']);
    expect(
      within(container)
        .getByRole('button', { name: 'dois – not started' })
        .getAttribute('disabled'),
    ).toBe('');
  });

  test('[SUBAGS-BUS-U02] a part goes to the subagent with its name opened during the call (not one from before, nor from another caller), or to the conversation it continues', async () => {
    document.documentElement.lang = 'pt';
    const continued: ToolEvent = {
      ...call,
      input: JSON.stringify({
        subagents: [
          { label: 'uma', task: 'Faça uma' },
          { label: 'de novo', task: 'Mais', conversation: 'antigo' },
        ],
      }),
    };
    const chats = [
      helper('antes', 'uma', 5),
      helper('outro', 'uma', 11, 'outra'),
      helper('parte-1', 'uma', 12),
      helper('antigo', 'velho', 1),
    ];
    const { container } = render(<SubagentsComponent chat="ola" result={done} tool={continued} />, {
      wrapper: inside(chats, { antigo: 'question' }, []),
    });
    await settled();
    expect(lines(container)).toStrictEqual([
      'uma · Opus 5.5 · Alto – abrir ao lado [agents ok more]',
      'de novo · Opus 5.5 · Alto – abrir ao lado [agents more]',
    ]);
    expect(within(container).getByLabelText('Espera sua resposta').tagName).toBe('svg');
    document.documentElement.lang = 'en';
  });

  test('[SUBAGS-BUS-U03] outside a conversation that says how, the parts only show (finished by the result); without a readable part yet, the call is a plain command', () => {
    document.documentElement.lang = 'en';
    const shown = render(<SubagentsComponent chat="ola" result={done} tool={call} />);
    expect(lines(shown.container)).toStrictEqual([
      'um – not started [agents ok]',
      'dois – not started [agents ok]',
    ]);
    shown.unmount();
    const early = render(
      <SubagentsComponent
        chat="ola"
        result={undefined}
        tool={{ ...call, input: '{"subagents":[{"lab' }}
      />,
    );
    expect(within(early.container).getByRole('button').textContent).toBe(
      'mcp__verbo__run_subagents{"subagents":[{"lab',
    );
    early.unmount();
  });
  test('[SUBAGS-BUS-U04] a call recorded cut in the middle of a task still finds each chat: by the conversation it continues, or by what the result says', () => {
    document.documentElement.lang = 'en';
    const cut: ToolEvent = {
      ...call,
      input:
        '{"subagents":[{"label":"de novo","conversation":"antigo","task":"Mais"},{"label":"nova","task":"Faça a página nova, sem rodar testes…',
    };
    const answered: ResultEvent = {
      ...done,
      summary:
        '## de novo (conversation: antigo; claude-code, claude-opus-5-5)\n\nFeito.\n\n## nova (conversation: parte-9; claude-code, claude-opus-5-5)\n\nFeito.',
    };
    const chats = [helper('antigo', 'velho', 1), helper('parte-9', 'outro nome', 30)];
    const { container } = render(<SubagentsComponent chat="ola" result={answered} tool={cut} />, {
      wrapper: inside(chats, {}, []),
    });
    expect(lines(container)).toStrictEqual([
      'de novo · claude-opus-5-5 – open beside [agents ok more]',
      'nova · claude-opus-5-5 – open beside [agents ok more]',
    ]);
  });
});
