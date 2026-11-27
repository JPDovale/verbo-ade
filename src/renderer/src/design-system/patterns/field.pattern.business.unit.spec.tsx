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
});
