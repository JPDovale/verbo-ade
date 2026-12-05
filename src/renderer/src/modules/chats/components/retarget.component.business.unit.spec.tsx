import { render, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { RetargetComponent } from './retarget.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';

const claude = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'default' as const,
  allowedTools: [],
  disallowedTools: [],
};
const codex = {
  provider: 'codex' as const,
  model: 'gpt-6-luna',
  reasoningEffort: 'low' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'read-only' as const,
};

/** O servidor responde os harnesses como os adapters se declaram. */
beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, (channel) =>
    Promise.resolve(
      channel === 'connections:harnesses' ? ok({ harnesses: ScriptedMock.harnesses }) : undefined,
    ),
  );
});

describe('RetargetComponent', () => {
  test('[CHRTGC-BUS-U01] in the same provider, says each setting that changed, from and to', async () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <RetargetComponent from={claude} to={{ ...claude, effort: 'max', permissionMode: 'plan' }} />,
    );
    await waitFor(() =>
      expect(within(container).getAllByRole('separator')[0]?.parentElement?.textContent).toBe(
        'Effort: High → Max · Permission mode: Ask → Plan only',
      ),
    );
  });

  test('[CHRTGC-BUS-U02] another provider says the move, the model and the settings of the new one', async () => {
    document.documentElement.lang = 'pt';
    const { container } = render(<RetargetComponent from={claude} to={codex} />);
    await waitFor(() =>
      expect(within(container).getAllByRole('separator')[0]?.parentElement?.textContent).toBe(
        'Claude Code → Codex · Modelo: claude-opus-5-5 → gpt-6-luna · Esforço: Alto → Baixo · Aprovações: Nunca · Sandbox: Só leitura',
      ),
    );
    document.documentElement.lang = 'en';
  });
});
