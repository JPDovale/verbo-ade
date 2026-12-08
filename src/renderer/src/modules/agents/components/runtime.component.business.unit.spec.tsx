import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Agent, Runtime } from '../../../../../shared/schemas/agent.schema';
import { useMine } from '../../projects/hooks/use-mine.hook';
import { RuntimeComponent } from './runtime.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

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

const PROJECT = '/home/ana/loja';
const vega: Agent = {
  slug: 'vega',
  name: 'Vega',
  description: '',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
  systemPrompt: '',
};
const CODEX: Runtime = {
  provider: 'codex',
  model: 'gpt-6.2-sol',
  reasoningEffort: 'high',
  approvalPolicy: 'on-request',
  sandbox: 'workspace-write',
};

/** A seção como a janela do agente a monta: com o arquivo da pessoa no projeto. */
function Host({ agent }: { readonly agent: Agent }) {
  const mine = useMine(PROJECT);
  return <RuntimeComponent agent={agent} mine={mine} />;
}

/** Os harnesses como os adapters se declaram, que a interface pede ao servidor. */
const HARNESSES: Record<string, unknown> = {
  'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
};

describe('RuntimeComponent', () => {
  test('[PJRUNC-BUS-U01] running as the project says, nothing shows under the box', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({
      'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
    });
    const { container } = render(<Host agent={vega} />);
    await waitFor(() => expect(calls.some((call) => call.channel === 'projects:mine')).toBe(true));
    await waitFor(() => expect(container.textContent).toBe(''));
    expect(within(container).queryByText('Yours')).toBe(null);
  });

  test('[PJRUNC-BUS-U02] a runtime of the person shows with its summary; back to the default clears it', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'projects:mine': ok({ person: 'ana', runtimes: { vega: CODEX }, accounts: {} }),
      'projects:choose': ok({ runtimes: {} }),
    };
    const calls = mainAnswering(answers);
    const { container } = render(<Host agent={vega} />);
    const view = within(container);
    expect(await view.findByText('Yours')).toBeInstanceOf(HTMLElement);
    answers['projects:mine'] = ok({ person: 'ana', runtimes: {}, accounts: {} });
    fireEvent.click(view.getByRole('button', { name: 'Back to the default' }));
    await waitFor(() => expect(view.queryByText('Yours')).toBe(null));
    expect(calls.filter((call) => call.channel === 'projects:choose').at(-1)?.input).toStrictEqual({
      path: PROJECT,
      agent: 'vega',
      runtime: null,
    });
  });

  test('[PJRUNC-BUS-U03] without a git user.name, it says how to set it', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'projects:mine': ok({ person: null, runtimes: {}, accounts: {} }),
    });
    const { container } = render(<Host agent={vega} />);
    const view = within(container);
    expect(await view.findByText(/git config user\.name/)).toBeInstanceOf(HTMLElement);
    expect(view.queryByRole('button')).toBe(null);
  });

  test('[PJRUNC-BUS-U04] a refused back to the default says why and keeps the runtime of the person', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'projects:mine': ok({ person: 'ana', runtimes: { vega: CODEX }, accounts: {} }),
      'projects:choose': fail({ code: 'io', message: 'Não deu para gravar.' }),
    });
    const { container } = render(<Host agent={vega} />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Back to the default' }));
    expect(await view.findByText('Não deu para gravar.')).toBeInstanceOf(HTMLParagraphElement);
    expect(view.getByText('Yours')).toBeInstanceOf(HTMLElement);
  });
});
