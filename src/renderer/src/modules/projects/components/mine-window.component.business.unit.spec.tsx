import { render, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { MineWindowComponent } from './mine-window.component';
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
      return Promise.resolve({ ...HARNESSES, ...BRANCHES, ...answers }[channel]);
    }),
  );
  return calls;
}

const PROJECT = '/home/ana/loja';
const BRANCHES: Record<string, unknown> = {
  'projects:branches': ok({ branches: ['main', 'dev'], current: 'dev', base: 'main' }),
  'projects:folders': ok({ folders: [], primary: null }),
  'triggers:list': ok({ triggers: [], invalid: [] }),
};
/** A janela como a seção a monta. */
function Host() {
  return <MineWindowComponent agents={[]} close={null} onOpen={vi.fn()} project={PROJECT} />;
}

/** Os harnesses como os adapters se declaram, que a interface pede ao servidor. */
const HARNESSES: Record<string, unknown> = {
  'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
};

describe('MineWindowComponent', () => {
  test('[PJMWNC-BUS-U05] the settings of the project start with its base branch', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({});
    const { container, unmount } = render(<Host />);
    const view = within(container);
    await waitFor(() =>
      expect(view.getByRole('button', { name: 'Base branch' }).textContent).toBe('main'),
    );
    expect(view.getByRole('banner').textContent).toBe('Project settings');
    expect(calls.find((call) => call.channel === 'projects:branches')?.input).toStrictEqual({
      path: PROJECT,
    });
    unmount();
  });
});
