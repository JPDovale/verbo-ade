import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Field } from './field.pattern';

describe('Field', () => {
  test('[FIEL0-BUS-U01] stacks a small muted title over the control, stretched to the full width', () => {
    const { container } = render(
      <Field title="Nome">
        <input aria-label="Nome" />
      </Field>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex flex-col gap-1 items-stretch"><p class="text-xs text-muted">Nome</p><input aria-label="Nome"></div>',
    );
  });

  test('[FIEL0-BUS-U02] with an action, the title and the action share the top line, the action on the right', () => {
    const { container } = render(
      <Field action={<button type="button">3</button>} title="Evals">
        <ul />
      </Field>,
    );
    const top = container.firstElementChild?.firstElementChild;
    expect(top?.textContent).toBe('Evals3');
    expect(top?.lastElementChild?.tagName).toBe('BUTTON');
    expect(top?.nextElementSibling?.tagName).toBe('UL');
  });
});
