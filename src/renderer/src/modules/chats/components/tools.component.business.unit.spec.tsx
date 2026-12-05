import { act, fireEvent, render, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { ToolsComponent } from './tools.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';

const at = '2026-11-26T10:00:00.000Z';
type ToolEvent = Extract<ChatEvent, { type: 'tool' }>;
type ResultEvent = Extract<ChatEvent, { type: 'result' }>;
const tools: ToolEvent[] = [
  { type: 'tool', at, call: 'a', name: 'Bash', input: 'ls' },
  { type: 'tool', at, call: 'b', name: 'Read', input: 'a.txt' },
];

/** O servidor responde os harnesses como os adapters se declaram. */
beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, (channel) =>
    Promise.resolve(
      channel === 'connections:harnesses' ? ok({ harnesses: ScriptedMock.harnesses }) : undefined,
    ),
  );
});

/** Os harnesses chegam do servidor (uma volta da fila de tarefas). */
async function settled(): Promise<void> {
  await act(
    () =>
      new Promise((resolve) => {
        setTimeout(resolve, 0);
      }),
  );
}

describe('ToolsComponent', () => {
  test('[CHTLSC-BUS-U01] closed, tells how many ran and that all went well; opened, each tool in a line, close together', async () => {
    document.documentElement.lang = 'en';
    const results = new Map<string, ResultEvent>([
      ['a', { type: 'result', at, call: 'a', ok: true, summary: 'ok' }],
      ['b', { type: 'result', at, call: 'b', ok: true, summary: 'ok' }],
    ]);
    const { container } = render(<ToolsComponent chat="ola" results={results} tools={tools} />);
    await settled();
    const view = within(container);
    const group = view.getByRole('button', { name: 'Ran 2 commands' });
    expect(group.querySelector('[data-icon="ok"]')?.getAttribute('class')).toBe(
      'lucide lucide-check shrink-0 size-3.5 text-positive',
    );
    fireEvent.click(group);
    const lines = view.getByRole('button', { name: 'Read' }).parentElement?.parentElement;
    expect(lines?.className).toBe('flex flex-col gap-0 items-stretch');
    expect(lines?.children).toHaveLength(2);
  });

  test('[CHTLSC-BUS-U02] while one runs it says so; when one failed, the mark is the failure', () => {
    const running = render(<ToolsComponent chat="ola" results={new Map()} tools={tools} />);
    expect(
      within(running.container).getByRole('button', { name: 'Running 2 commands…' }).textContent,
    ).toBe('Running 2 commands…');
    running.unmount();
    const failed = new Map<string, ResultEvent>([
      ['a', { type: 'result', at, call: 'a', ok: true, summary: 'ok' }],
      ['b', { type: 'result', at, call: 'b', ok: false, summary: 'não existe' }],
    ]);
    const { container } = render(<ToolsComponent chat="ola" results={failed} tools={tools} />);
    expect(
      within(container)
        .getByRole('button', { name: 'Ran 2 commands' })
        .querySelector('[data-icon="close"]')
        ?.getAttribute('class'),
    ).toBe('lucide lucide-x shrink-0 size-3.5 text-danger');
  });
});
