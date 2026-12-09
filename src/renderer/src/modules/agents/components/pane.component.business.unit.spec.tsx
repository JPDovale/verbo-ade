import { render, waitFor, within } from '@testing-library/react';
import { useReducer } from 'react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useRevision } from '../../projects/hooks/use-revision.hook';
import { usePlan } from '../../rooms/hooks/use-plan.hook';
import { useDraft } from '../hooks/use-draft.hook';
import { tilesReducer } from '../reducers/tiles.reducer';
import { useTiles } from '../hooks/use-tiles.hook';
import { PaneComponent } from './pane.component';

/** Uma mesa só, guardada aqui, nas boas-vindas: a vista dela muda pelo layout. */
function useDeskTiles() {
  const [state, dispatch] = useReducer(tilesReducer, {
    columns: [['w0']],
    frames: { w0: { tabs: ['t0'], active: 't0' } },
    contexts: { t0: { kind: 'welcome' } },
    next: 1,
  });
  return useTiles(state, dispatch);
}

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
    'agents:list': ok({ agents: [vega], invalid: [], revisions: {} }),
    'agents:scripts': ok({ scripts: {} }),
    'rooms:list': ok({ rooms: [], invalid: [], revisions: {} }),
    'connections:list': ok({ connections: [] }),
    'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
    'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
    'projects:branches': ok({ branches: ['main'], current: 'main', base: null }),
    'projects:folders': ok({ folders: [], primary: null }),
  };
  window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(answers[channel]));
}

/** A primeira janela, mostrando o agente do lugar dado. */
function Harness({
  project,
  onLabel,
}: {
  readonly project: string;
  readonly onLabel?: (label: { readonly label: string }) => void;
}) {
  const tiles = useDeskTiles();
  const editor = useDraft([]);
  const plan = usePlan([]);
  const revision = useRevision();
  return (
    <PaneComponent
      browser={{
        key: '',
        ownerOf: () => '',
        claimed: {},
        claim: () => {},
        last: undefined,
        remember: () => {},
      }}
      chats={undefined}
      context=""
      connected
      connections={{ status: 'loading' }}
      editor={editor}
      frame="w0"
      moves={undefined}
      onConnect={() => {}}
      onLabel={onLabel}
      plan={plan}
      revision={revision}
      tab={{ id: 't0', context: { kind: 'agent', slug: 'vega', project } }}
      tiles={tiles}
    />
  );
}

describe('PaneComponent', () => {
  test('[PANE-BUS-U01] the window reads the agents of its own place, and tells its tab the agent name', async () => {
    mainAnswering();
    const labels: string[] = [];
    const { container, unmount } = render(
      <Harness onLabel={({ label }) => labels.push(label)} project="/loja" />,
    );
    await waitFor(() => expect(container.querySelector('header')?.textContent).toBe('Revisora'));
    expect(within(container).getAllByRole('button', { name: 'Close' })).toHaveLength(1);
    await waitFor(() => expect(labels.at(-1)).toBe('Revisora'));
    unmount();
  });
});
