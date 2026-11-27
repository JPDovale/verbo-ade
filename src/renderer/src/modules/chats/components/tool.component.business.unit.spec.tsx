import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { ToolComponent } from './tool.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.imago = bridgeOf(imagoContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const at = '2026-11-26T10:00:00.000Z';
const tool = { type: 'tool', at, call: 'c1', name: 'Bash', input: 'ls -la' } as const;

describe('ToolComponent', () => {
  test('[CHTOOC-BUS-U01] shows the tool, its input and the summary of the result; without output, no button', () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({});
    const { container } = render(
      <ToolComponent
        chat="ola"
        result={{ type: 'result', at, call: 'c1', ok: false, summary: 'Saiu com 2.' }}
        tool={tool}
      />,
    );
    expect(container.textContent).toBe('Bashls -laSaiu com 2.');
    expect(within(container).getByText('ls -la').tagName).toBe('PRE');
    expect(within(container).getByText('Saiu com 2.').className).toBe('text-xs text-danger');
    expect(within(container).queryByRole('button')).toBe(null);
    expect(calls).toStrictEqual([]);
  });

  test('[CHTOOC-BUS-U02] the full output is read only when asked, and can be hidden again', async () => {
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
    const view = within(container);
    expect(calls).toStrictEqual([]);
    fireEvent.click(view.getByRole('button', { name: 'Full output' }));
    expect((await view.findByText('total 0')).tagName).toBe('PRE');
    expect(calls).toStrictEqual([
      { channel: 'chats:file', input: { id: 'ola', path: 'outputs/c1.log' } },
    ]);
    fireEvent.click(view.getByRole('button', { name: 'Hide output' }));
    expect(view.queryByText('total 0')).toBe(null);
  });

  test('[CHTOOC-BUS-U03] still running, only the tool shows; an output that cannot be read says so', async () => {
    mainAnswering({ 'chats:file': fail({ code: 'not-found', message: 'não existe' }) });
    const running = render(<ToolComponent chat="ola" result={undefined} tool={tool} />);
    expect(running.container.textContent).toBe('Bashls -la');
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
    fireEvent.click(within(container).getByRole('button', { name: 'Full output' }));
    expect((await within(container).findByText('Could not read the file.')).tagName).toBe('P');
  });
});
