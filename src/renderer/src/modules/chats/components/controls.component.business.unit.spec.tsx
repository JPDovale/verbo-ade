import { act, render, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { useDraft } from '../../agents/hooks/use-draft.hook';
import type { Session } from '../hooks/use-session.hook';
import { ControlsComponent, type Shown } from './controls.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';

const personal: Connection = {
  id: 'claude-code-pessoal',
  provider: 'claude-code',
  label: 'Pessoal',
  auth: 'subscription',
};
const choices = {
  all: [personal],
  usable: [personal],
  account: personal.id,
  chooseAccount: () => {},
};
const usage = { type: 'usage', at: '2026-11-26T10:00:01.000Z', used: 50 } as const;

/** Os seletores com um rascunho de verdade: o do chat novo e, com `live`, o do chat aberto. */
function Harness({
  shown,
  live = () => void 0,
}: {
  readonly shown: Shown;
  readonly live?: (session: Session) => Session | undefined;
}) {
  const editor = useDraft([], undefined, ['claude-code']);
  const session: Session = { editor, choices, usage };
  return (
    <ControlsComponent
      fresh={{ editor, choices }}
      live={live(session)}
      shown={shown}
      workspace="Onde"
    />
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

describe('ControlsComponent', () => {
  test('[CONTRO-BUS-U01] a new chat shows its remembered choices and where it works, with no context window', async () => {
    document.documentElement.lang = 'en';
    const { container } = render(<Harness shown="starter" />);
    await settled();
    const view = within(container);
    expect(view.getByRole('button', { name: 'Model' }).textContent).toBe('Opus 5.5');
    expect(container.textContent).toBe('Opus 5.5HighAskOnde');
    expect(view.queryByRole('img', { name: 'Context: 50 tokens' })).toBe(null);
  });

  test('[CONTRO-BUS-U02] an open chat shows its own choices and its context window; before its session, nothing', async () => {
    document.documentElement.lang = 'en';
    const live = render(<Harness live={(session) => session} shown="opened" />);
    await settled();
    const view = within(live.container);
    expect(view.getByRole('button', { name: 'Model' }).textContent).toBe('Opus 5.5');
    expect(view.getByRole('img', { name: 'Context: 50 tokens' }).tagName).toBe('svg');
    const waiting = render(<Harness shown="opened" />);
    await settled();
    expect(waiting.container.textContent).toBe('');
  });
});
