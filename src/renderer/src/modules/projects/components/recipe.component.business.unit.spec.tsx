import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { RecipeComponent } from './recipe.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const shop = '/home/ana/loja';
const suggested = 'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n';
const written = 'version: 1\nrun: pnpm start\nports:\n  - env: PORT\n';
const SUGGESTED_HINT =
  'The project has no recipe yet: this one was mapped from the repository. Adjust it and save.';
const WRITTEN_HINT =
  'The recipe in .verbo/sandbox.yaml, versioned with the project. Every sandbox gets its own ports in the port variables.';

describe('RecipeComponent', () => {
  test('[RECIPE-BUS-U01] with no recipe, the field starts on the one mapped from the repository, and says so', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({ 'sandboxes:recipe': ok({ text: null, suggested }) });
    const { container } = render(<RecipeComponent project={shop} />);
    const view = within(container);
    expect(container.textContent).toBe('How the app starts');
    const field = await view.findByRole('textbox', { name: 'How the app starts' });
    expect(field).toBeInstanceOf(HTMLTextAreaElement);
    expect(field.getAttribute('aria-label')).toBe('How the app starts');
    expect(container.querySelector('textarea')?.value).toBe(suggested);
    expect(view.getByText(SUGGESTED_HINT)).toBeInstanceOf(HTMLElement);
  });

  test('[RECIPE-BUS-U02] with a written recipe, the field starts on it', async () => {
    mainAnswering({ 'sandboxes:recipe': ok({ text: written, suggested }) });
    const { container } = render(<RecipeComponent project={shop} />);
    const view = within(container);
    expect(await view.findByText(WRITTEN_HINT)).toBeInstanceOf(HTMLElement);
    expect(container.querySelector('textarea')?.value).toBe(written);
    expect(view.queryByText(SUGGESTED_HINT)).toBe(null);
  });

  test('[RECIPE-BUS-U03] saving writes what is in the field and says it was saved; a refusal shows why', async () => {
    const answers: Record<string, unknown> = {
      'sandboxes:recipe': ok({ text: null, suggested }),
      'sandboxes:save': fail({ code: 'invalid-recipe', message: 'Falta o run.' }),
    };
    const calls = mainAnswering(answers);
    const { container } = render(<RecipeComponent project={shop} />);
    const view = within(container);
    const field = await view.findByRole('textbox', { name: 'How the app starts' });
    fireEvent.change(field, { target: { value: 'version: 1\n' } });
    fireEvent.click(view.getByRole('button', { name: 'Save recipe' }));
    expect(await view.findByText('Falta o run.')).toBeInstanceOf(HTMLElement);
    answers['sandboxes:save'] = ok({ text: written });
    answers['sandboxes:recipe'] = ok({ text: written, suggested });
    fireEvent.change(field, { target: { value: written } });
    fireEvent.click(view.getByRole('button', { name: 'Save recipe' }));
    expect(await view.findByText('Recipe saved.')).toBeInstanceOf(HTMLElement);
    expect(view.queryByText('Falta o run.')).toBe(null);
    expect(calls).toStrictEqual([
      { channel: 'sandboxes:recipe', input: { project: shop } },
      { channel: 'sandboxes:save', input: { project: shop, text: 'version: 1\n' } },
      { channel: 'sandboxes:save', input: { project: shop, text: written } },
      { channel: 'sandboxes:recipe', input: { project: shop } },
    ]);
  });

  test('[RECIPE-BUS-U04] a recipe that does not come shows why, with no field', async () => {
    mainAnswering({ 'sandboxes:recipe': fail({ code: 'io-failed', message: 'Sem leitura.' }) });
    const { container } = render(<RecipeComponent project={shop} />);
    const view = within(container);
    expect(await view.findByText('Sem leitura.')).toBeInstanceOf(HTMLElement);
    expect(container.textContent).toBe('How the app startsSem leitura.');
    expect(view.queryByRole('textbox')).toBe(null);
  });
});
