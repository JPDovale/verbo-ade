import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { PanelComponent } from './panel.component';

/** A ponte de verdade, com o processo principal respondendo por canal. */
function mainAnswering(answers: Record<string, unknown>): void {
  window.imago = bridgeOf(imagoContracts, (channel) => Promise.resolve(answers[channel]));
}

/** A seção: a área principal com o cabeçalho (o título e a pasta dos agentes) e, depois dele, `body`. */
function panelWith(body: string): string {
  return (
    '<main class="min-w-0 flex-1 overflow-y-auto px-8 py-6"><div class="mx-auto flex max-w-2xl flex-col gap-5">' +
    '<div class="flex flex-col gap-1 items-start">' +
    '<p class="text-base font-semibold text-text">Agentes</p><p class="text-xs text-faint">' +
    '<code class="rounded bg-surface px-1 py-0.5 font-mono text-xs">~/.imago/agents</code></p></div>' +
    `${body}</div></main>`
  );
}

/** A marca pequena do harness, como a Brand a desenha. */
function brandOf(provider: 'claude-code' | 'codex'): string {
  return render(<Brand name={provider} size="small" />).container.innerHTML;
}

/** O cartão com uma linha por agente. */
function cardOf(rows: string): string {
  return `<section class="flex w-full flex-col divide-y divide-line rounded-lg border border-line bg-surface">${rows}</section>`;
}

function rowOf(provider: 'claude-code' | 'codex', name: string, description: string): string {
  return (
    `<div class="flex min-h-11 items-center gap-2.5 px-3 py-1.5">${brandOf(provider)}` +
    `<span class="min-w-0 truncate text-xs text-text">${name}</span>` +
    `<span class="min-w-0 truncate text-xs text-faint">${description}</span></div>`
  );
}

function warningOf(message: string): string {
  return `<span class="shrink-0 rounded border px-1.5 text-xs leading-5 border-accent text-accent">${message}</span>`;
}

const EMPTY = '<p class="text-xs text-faint">Nenhum agente ainda.</p>';

const writer = {
  slug: 'writer',
  name: 'Escritor',
  description: 'Escreve a documentação.',
  systemPrompt: 'Escreva.',
  runtime: {
    provider: 'claude-code',
    model: 'opus',
    effort: 'high',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
} as const;
const reviewer = {
  slug: 'reviewer',
  name: 'Revisor',
  description: 'Revisa o código.',
  systemPrompt: 'Revise.',
  runtime: {
    provider: 'codex',
    model: 'gpt-5',
    reasoningEffort: 'high',
    approvalPolicy: 'never',
    sandbox: 'read-only',
  },
} as const;

describe('PanelComponent', () => {
  test('[AGPANC-BUS-U01] shows only the header while the list has not come', () => {
    mainAnswering({ 'agents:list': new Promise(() => {}) });
    const { container } = render(<PanelComponent />);
    expect(container.innerHTML).toBe(panelWith(''));
  });

  test('[AGPANC-BUS-U02] shows why the agents did not come, in the danger tone', async () => {
    mainAnswering({ 'agents:list': fail({ code: 'agents-unreadable', message: 'Sem pasta.' }) });
    const { container } = render(<PanelComponent />);
    await within(container).findByText('Sem pasta.');
    expect(container.innerHTML).toBe(panelWith('<p class="text-xs text-danger">Sem pasta.</p>'));
  });

  test('[AGPANC-BUS-U03] with no agents and no invalid files, says there is none yet', async () => {
    mainAnswering({ 'agents:list': ok({ agents: [], invalid: [] }) });
    const { container } = render(<PanelComponent />);
    await within(container).findByText('Nenhum agente ainda.');
    expect(container.innerHTML).toBe(panelWith(EMPTY));
  });

  test('[AGPANC-BUS-U04] shows a card with a row per agent: the mark of the harness, the name and the description', async () => {
    mainAnswering({ 'agents:list': ok({ agents: [writer, reviewer], invalid: [] }) });
    const { container } = render(<PanelComponent />);
    await within(container).findByText('Escritor');
    expect(container.innerHTML).toBe(
      panelWith(
        cardOf(
          rowOf('claude-code', 'Escritor', 'Escreve a documentação.') +
            rowOf('codex', 'Revisor', 'Revisa o código.'),
        ),
      ),
    );
  });

  test('[AGPANC-BUS-U05] shows a warning badge per file that is not an agent, after the card', async () => {
    mainAnswering({
      'agents:list': ok({
        agents: [reviewer],
        invalid: [
          { scope: 'config', path: '/u/.imago/agents/a.md', message: 'a.md: falta o nome.' },
          { scope: 'config', path: '/u/.imago/agents/b.md', message: 'b.md: provedor inválido.' },
        ],
      }),
    });
    const { container } = render(<PanelComponent />);
    await within(container).findByText('Revisor');
    expect(container.innerHTML).toBe(
      panelWith(
        cardOf(rowOf('codex', 'Revisor', 'Revisa o código.')) +
          warningOf('a.md: falta o nome.') +
          warningOf('b.md: provedor inválido.'),
      ),
    );
  });

  test('[AGPANC-BUS-U06] with only invalid files, says there is no agent yet and shows their badges', async () => {
    mainAnswering({
      'agents:list': ok({
        agents: [],
        invalid: [
          { scope: 'config', path: '/u/.imago/agents/a.md', message: 'a.md: falta o nome.' },
        ],
      }),
    });
    const { container } = render(<PanelComponent />);
    await within(container).findByText('a.md: falta o nome.');
    expect(container.innerHTML).toBe(panelWith(EMPTY + warningOf('a.md: falta o nome.')));
  });
});
