import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { useDraft } from '../hooks/use-draft.hook';
import { AccessComponent } from './access.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';

const GITHUB = {
  name: 'github',
  transport: 'stdio' as const,
  command: 'npx',
  args: ['gh'],
  env: {},
};

/** O acesso com um rascunho de verdade; o rascunho aparece em JSON embaixo, para conferir. */
function Harness() {
  const editor = useDraft([], () => 0, ['claude-code']);
  return (
    <>
      <AccessComponent editor={editor} />
      <output>{JSON.stringify(editor.draft.mcp)}</output>
    </>
  );
}

/** Uma conta do Claude Code com o servidor `github`, que oferece duas ferramentas. */
function mainWith(servers: readonly unknown[]): void {
  const answers: Record<string, unknown> = {
    'connections:list': ok({
      connections: [
        { id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' },
      ],
    }),
    'connections:mcps': ok({ id: 'claude-casa', servers }),
    'connections:tools': ok({
      id: 'claude-casa',
      servers: [
        {
          server: 'github',
          status: 'connected',
          tools: [{ name: 'create_issue', description: 'Abre uma issue' }, { name: 'merge' }],
        },
      ],
    }),
  };
  window.verbo = bridgeOf(verboContracts, (channel) =>
    Promise.resolve({ ...HARNESSES, ...answers }[channel]),
  );
}

/** Os harnesses como os adapters se declaram, que a interface pede ao servidor. */
const HARNESSES: Record<string, unknown> = {
  'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
};

describe('AccessComponent', () => {
  test('[AGACCC-BUS-U01] without servers in the accounts of the provider, says where to add them', async () => {
    document.documentElement.lang = 'en';
    mainWith([]);
    const { container } = render(<Harness />);
    expect(
      (
        await within(container).findByText(
          'The accounts of this provider have no MCP server. Add them in Settings → Connections.',
        )
      ).tagName,
    ).toBe('P');
  });

  test('[AGACCC-BUS-U02] giving access to a server grants all its tools; its line opens them, unchecking one keeps the others, all again means all; the bin takes it away', async () => {
    document.documentElement.lang = 'en';
    mainWith([GITHUB]);
    const { container } = render(<Harness />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Give access to a server' }));
    fireEvent.click(view.getByText('github'));
    expect(container.querySelector('output')?.textContent).toBe('[{"server":"github"}]');
    expect(view.getByText('All tools').className).toBe('min-w-0 truncate text-xs text-faint');
    expect(view.queryByRole('button', { name: 'Give access to a server' })).toBeNull();
    fireEvent.click(view.getByRole('button', { name: 'github: Choose the tools' }));
    expect((await view.findByText('create_issue')).nextElementSibling?.textContent).toBe(
      'Abre uma issue',
    );
    expect(container.querySelector('output')?.textContent).toBe('[{"server":"github"}]');
    fireEvent.click(view.getByText('merge'));
    expect(container.querySelector('output')?.textContent).toBe(
      '[{"server":"github","tools":["create_issue"]}]',
    );
    expect(view.getByText('1 tool').className).toBe('min-w-0 truncate text-xs text-faint');
    fireEvent.click(view.getByText('merge'));
    expect(container.querySelector('output')?.textContent).toBe('[{"server":"github"}]');
    fireEvent.click(view.getByText('merge'));
    fireEvent.click(view.getByText('All tools', { selector: 'button span' }));
    expect(container.querySelector('output')?.textContent).toBe('[{"server":"github"}]');
    fireEvent.click(view.getByRole('button', { name: 'Take away github' }));
    await waitFor(() => expect(container.querySelector('output')?.textContent).toBe('[]'));
  });
});
