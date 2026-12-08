import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useEvals } from '../hooks/use-evals.hook';
import { EvalsComponent } from './evals.component';

/** A ponte de verdade, com o processo principal respondendo por canal. */
function mainAnswering(answers: Record<string, unknown>): void {
  window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(answers[channel]));
}

const DEV: Agent = {
  slug: 'dev',
  name: 'Dev',
  description: '',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'acceptEdits',
    allowedTools: [],
    disallowedTools: [],
  },
  systemPrompt: '',
  evals: [
    { name: 'Lint', script: 'evals/lint.sh' },
    { name: 'Unitários', suite: 'unit' },
  ],
  attempts: 2,
};

/** Os evals na edição do agente, com o salvar que a janela dele daria (aqui, um botão só). */
function Editing({
  agent,
  onSave,
}: {
  readonly agent: Agent;
  readonly onSave: (agent: Agent, scripts: Record<string, string>) => Promise<string | null>;
}) {
  const evals = useEvals(agent, '/repos/loja', onSave);
  return (
    <>
      <EvalsComponent evals={evals} />
      <button disabled={!evals.dirty} onClick={() => void evals.save()} type="button">
        save
      </button>
      {evals.saved && <span>saved</span>}
    </>
  );
}

/** O editor do agente dado, anotando o que vai ser gravado. */
function editor(agent: Agent = DEV) {
  mainAnswering({ 'agents:scripts': ok({ scripts: { 'lint.sh': '#!/bin/sh\npnpm lint\n' } }) });
  const saved: unknown[] = [];
  const { container } = render(
    <Editing
      agent={agent}
      onSave={(next, scripts) => {
        saved.push({ evals: next.evals, attempts: next.attempts, scripts });
        return Promise.resolve(null);
      }}
    />,
  );
  return { container, saved, view: within(container) };
}

describe('EvalsComponent (agents)', () => {
  test('[AGEVLC-BUS-U01] lists the evals with what each runs, and up to how many rounds they have to pass', async () => {
    document.documentElement.lang = 'en';
    const { view } = editor();
    await waitFor(() => expect(view.getByRole('button', { name: 'Lint' }).tagName).toBe('BUTTON'));
    expect(view.getByText('evals/lint.sh').tagName).toBe('SPAN');
    expect(view.getByText('Test suite: unit').tagName).toBe('SPAN');
    expect(view.getByText('Rounds to pass').tagName).toBe('SPAN');
    expect(view.getByRole('button', { name: 'Up to 2 rounds to pass' }).textContent).toBe('2');
    expect(view.queryByLabelText('Name')).toBeNull();
    expect(view.getByRole('button', { name: 'save' }).hasAttribute('disabled')).toBe(true);
  });

  test('[AGEVLC-BUS-U02] adding a script eval and saving (with the window) hands the agent with it and its script', async () => {
    document.documentElement.lang = 'en';
    const { view, saved } = editor();
    await waitFor(() => expect(view.getByRole('button', { name: 'Lint' }).tagName).toBe('BUTTON'));
    fireEvent.click(view.getByRole('button', { name: 'New eval' }));
    fireEvent.change(view.getByLabelText('Name'), { target: { value: 'Tipos' } });
    fireEvent.change(view.getByLabelText('Script (runs by its shebang, or by sh)'), {
      target: { value: '#!/bin/sh\ntsc --noEmit\n' },
    });
    fireEvent.click(view.getByRole('button', { name: 'Add eval' }));
    expect(view.queryByLabelText('Name')).toBeNull();
    fireEvent.click(view.getByRole('button', { name: 'Up to 2 rounds to pass' }));
    fireEvent.click(view.getByRole('button', { name: '1' }));
    fireEvent.click(view.getByRole('button', { name: 'save' }));
    await waitFor(() => expect(view.getByText('saved').tagName).toBe('SPAN'));
    expect(saved).toStrictEqual([
      {
        evals: [
          { name: 'Lint', script: 'evals/lint.sh' },
          { name: 'Unitários', suite: 'unit' },
          { name: 'Tipos', script: 'evals/tipos.sh' },
        ],
        attempts: 1,
        scripts: { 'lint.sh': '#!/bin/sh\npnpm lint\n', 'tipos.sh': '#!/bin/sh\ntsc --noEmit\n' },
      },
    ]);
  });

  test('[AGEVLC-BUS-U03] a suite eval takes the id of the suite; removing one takes it out; a script opens to edit', async () => {
    document.documentElement.lang = 'pt';
    const { view, saved } = editor({ ...DEV, attempts: undefined });
    await waitFor(() => expect(view.getByRole('button', { name: 'Lint' }).tagName).toBe('BUTTON'));
    fireEvent.click(view.getByRole('button', { name: 'Lint' }));
    fireEvent.change(
      view.getAllByLabelText('Script (roda pelo shebang, ou pelo sh)')[0] ?? document.body,
      {
        target: { value: 'pnpm lint --fix\n' },
      },
    );
    fireEvent.click(view.getByRole('button', { name: 'Tirar Unitários' }));
    fireEvent.click(view.getByRole('button', { name: 'Novo eval' }));
    fireEvent.change(view.getByLabelText('Nome'), { target: { value: 'E2E' } });
    fireEvent.click(view.getByRole('button', { name: 'Bateria de testes' }));
    fireEvent.change(view.getByLabelText('Id da bateria (do .verbo/sandbox.yaml)'), {
      target: { value: 'e2e' },
    });
    fireEvent.click(view.getByRole('button', { name: 'Adicionar eval' }));
    fireEvent.click(view.getByRole('button', { name: 'save' }));
    await waitFor(() => expect(saved.length).toBe(1));
    expect(saved[0]).toStrictEqual({
      evals: [
        { name: 'Lint', script: 'evals/lint.sh' },
        { name: 'E2E', suite: 'e2e' },
      ],
      attempts: undefined,
      scripts: { 'lint.sh': 'pnpm lint --fix\n' },
    });
    document.documentElement.lang = 'en';
  });
});
