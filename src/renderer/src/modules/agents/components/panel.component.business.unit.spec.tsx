import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { PanelComponent } from './panel.component';

/** A ponte de verdade, com o processo principal respondendo por canal. */
function mainAnswering(answers: Record<string, unknown>): void {
  window.imago = bridgeOf(imagoContracts, (channel) => Promise.resolve(answers[channel]));
}

/** A seção: a pilha com o cabeçalho (título e a explicação) e, depois dele, `body`. */
function panelWith(body: string): string {
  return (
    '<div class="flex flex-col gap-4 items-start"><div class="flex flex-col gap-2 items-start">' +
    '<p class="text-lg font-bold text-text">Agentes</p><p class="text-sm font-semibold text-muted">' +
    'Cada agente é um arquivo em <code class="rounded-xs bg-surface-raised px-1.5 py-0.5 font-mono ' +
    'text-sm font-semibold">~/.imago/agents/&lt;nome&gt;.md</code>: o comportamento dele (modelo, ' +
    `esforço, aprovações) e o prompt de sistema.</p></div>${body}</div>`
  );
}

function cardOf(name: string, provider: string, description: string): string {
  return (
    '<section class="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">' +
    `<div class="flex flex-row gap-2 items-center"><p class="text-base font-semibold text-text">${name}</p>` +
    '<span class="rounded-full border px-2 py-0.5 text-xs font-semibold border-border text-muted">' +
    `${provider}</span></div><p class="text-sm font-semibold text-muted">${description}</p></section>`
  );
}

function warningOf(message: string): string {
  return `<span class="rounded-full border px-2 py-0.5 text-xs font-semibold border-warning text-warning">${message}</span>`;
}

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
  test('[AGPANC-BUS-U01] says it is loading the agents while the list has not come', () => {
    mainAnswering({ 'agents:list': new Promise(() => {}) });
    const { container } = render(<PanelComponent />);
    expect(container.innerHTML).toBe(
      panelWith('<p class="text-base font-semibold text-muted">Carregando agentes…</p>'),
    );
  });

  test('[AGPANC-BUS-U02] shows why the agents did not come', async () => {
    mainAnswering({ 'agents:list': fail({ code: 'agents-unreadable', message: 'Sem pasta.' }) });
    const { container } = render(<PanelComponent />);
    await within(container).findByText('Sem pasta.');
    expect(container.innerHTML).toBe(
      panelWith('<p class="text-base font-semibold text-muted">Sem pasta.</p>'),
    );
  });

  test('[AGPANC-BUS-U03] with no agents and no invalid files, says there is none yet', async () => {
    mainAnswering({ 'agents:list': ok({ agents: [], invalid: [] }) });
    const { container } = render(<PanelComponent />);
    await within(container).findByText('Nenhum agente ainda.');
    expect(container.innerHTML).toBe(
      panelWith('<p class="text-base font-semibold text-muted">Nenhum agente ainda.</p>'),
    );
  });

  test('[AGPANC-BUS-U04] shows a card per agent, with its name, provider and description', async () => {
    mainAnswering({ 'agents:list': ok({ agents: [writer, reviewer], invalid: [] }) });
    const { container } = render(<PanelComponent />);
    await within(container).findByText('Escritor');
    expect(container.innerHTML).toBe(
      panelWith(
        cardOf('Escritor', 'Claude Code', 'Escreve a documentação.') +
          cardOf('Revisor', 'Codex', 'Revisa o código.'),
      ),
    );
  });

  test('[AGPANC-BUS-U05] shows a warning badge per file that is not an agent, after the cards', async () => {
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
        cardOf('Revisor', 'Codex', 'Revisa o código.') +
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
    expect(container.innerHTML).toBe(
      panelWith(
        '<p class="text-base font-semibold text-muted">Nenhum agente ainda.</p>' +
          warningOf('a.md: falta o nome.'),
      ),
    );
  });
});
