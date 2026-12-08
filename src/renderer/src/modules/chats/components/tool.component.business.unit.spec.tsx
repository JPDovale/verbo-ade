import { act, fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { ToolComponent } from './tool.component';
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
const tool = { type: 'tool', at, call: 'c1', name: 'Bash', input: 'ls -la' } as const;

/** Os harnesses como os adapters se declaram, que a interface pede ao servidor. */
const HARNESSES: Record<string, unknown> = {
  'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
};

/** Os harnesses chegam do servidor (uma volta da fila de tarefas). */
async function settled(): Promise<void> {
  await act(() => Promise.resolve());
}

describe('ToolComponent', () => {
  test('[CHTOOC-BUS-U01] closed in one line (the tool, the start of its input, how it went); opened, its input and the summary; without output, no button', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({});
    const { container } = render(
      <ToolComponent
        chat="ola"
        result={{ type: 'result', at, call: 'c1', ok: false, summary: 'Saiu com 2.' }}
        tool={tool}
      />,
    );
    await settled();
    const line = within(container).getByRole('button', { name: 'Bash' });
    expect(line.getAttribute('aria-expanded')).toBe('false');
    expect(container.textContent).toBe('Bashls -la');
    expect(line.querySelector('[data-icon="close"]')?.getAttribute('class')).toBe(
      'lucide lucide-x shrink-0 size-3.5 text-danger',
    );
    fireEvent.click(line);
    expect(container.querySelector('pre')?.textContent).toBe('ls -la');
    expect(within(container).getByText('Saiu com 2.').className).toBe('text-xs text-danger');
    expect(within(container).queryByRole('button', { name: 'Full output' })).toBe(null);
    expect(calls).toStrictEqual([]);
  });

  test('[CHTOOC-BUS-U02] with an output, opened it shows the button and not the summary; the full output is read only when asked, and can be hidden again', async () => {
    const calls = mainAnswering({ 'chats:file': ok({ kind: 'text', text: 'total 0\n' }) });
    const { container } = render(
      <ToolComponent
        chat="ola"
        result={{
          type: 'result',
          at,
          call: 'c1',
          ok: true,
          summary: 'Saiu com 0.',
          output: 'outputs/c1.log',
        }}
        tool={tool}
      />,
    );
    await settled();
    const view = within(container);
    expect(calls).toStrictEqual([]);
    fireEvent.click(view.getByRole('button', { name: 'Bash' }));
    expect(view.queryByText('Saiu com 0.')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Full output' }));
    expect((await view.findByText('total', { exact: false })).textContent).toBe('total 0\n');
    expect(calls).toStrictEqual([
      { channel: 'chats:file', input: { id: 'ola', path: 'outputs/c1.log' } },
    ]);
    fireEvent.click(view.getByRole('button', { name: 'Hide output' }));
    expect(view.queryByText('total', { exact: false })).toBe(null);
  });

  test('[CHTOOC-BUS-U03] still running, the line spins; an output that cannot be read says so', async () => {
    mainAnswering({ 'chats:file': fail({ code: 'not-found', message: 'não existe' }) });
    const running = render(<ToolComponent chat="ola" result={undefined} tool={tool} />);
    expect(running.container.textContent).toBe('Bashls -la');
    expect(running.container.querySelector('[data-icon="loading"]')?.getAttribute('class')).toBe(
      'lucide lucide-loader-circle lucide-loader-2 shrink-0 size-3.5 text-faint animate-spin',
    );
    running.unmount();
    const { container } = render(
      <ToolComponent
        chat="ola"
        result={{
          type: 'result',
          at,
          call: 'c1',
          ok: true,
          summary: 'ok',
          output: 'outputs/c1.log',
        }}
        tool={tool}
      />,
    );
    fireEvent.click(within(container).getByRole('button', { name: 'Bash' }));
    fireEvent.click(within(container).getByRole('button', { name: 'Full output' }));
    expect((await within(container).findByText('Could not read the file.')).tagName).toBe('P');
  });
});
