import { render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useRevision } from '../../projects/hooks/use-revision.hook';
import { usePlan } from '../../rooms/hooks/use-plan.hook';
import { useDraft } from '../hooks/use-draft.hook';
import { useTiles } from '../hooks/use-tiles.hook';
import { PaneComponent } from './pane.component';

const vega: Agent = {
  slug: 'vega',
  name: 'Revisora',
  description: '',
  codename: 'Vega',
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

/** A ponte de verdade: um agente no lugar pedido, nenhuma sala. */
function mainAnswering(): void {
  const answers: Record<string, unknown> = {
    'agents:list': ok({ agents: [vega], invalid: [] }),
    'agents:scripts': ok({ scripts: {} }),
    'rooms:list': ok({ rooms: [], invalid: [] }),
    'connections:list': ok({ connections: [] }),
    'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
    'projects:branches': ok({ branches: ['main'], current: 'main', base: null }),
  };
  window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(answers[channel]));
}

/** A primeira janela, mostrando o agente do lugar dado. */
function Harness({ project }: { readonly project: string }) {
  const tiles = useTiles();
  const editor = useDraft([]);
  const plan = usePlan([]);
  const revision = useRevision();
  return (
    <PaneComponent
      chats={undefined}
      connected
      connections={{ status: 'loading' }}
      editor={editor}
      moves={undefined}
      onConnect={() => {}}
      plan={plan}
      revision={revision}
      tile={{ id: 'w0', context: { kind: 'agent', slug: 'vega', project } }}
      tiles={tiles}
    />
  );
}

describe('PaneComponent', () => {
  test('[PANE-BUS-U01] the window reads the agents of its own place', async () => {
    mainAnswering();
    const { container, unmount } = render(<Harness project="/loja" />);
    await waitFor(() =>
      expect(container.querySelector('header')?.textContent).toBe('RevisoraVega'),
    );
    expect(within(container).getAllByRole('button', { name: 'Close' })).toHaveLength(1);
    unmount();
  });
});
