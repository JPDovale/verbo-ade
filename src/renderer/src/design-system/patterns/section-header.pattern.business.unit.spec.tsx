import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { SectionHeader } from './section-header.pattern';

describe('SectionHeader', () => {
  test('[SECHDR-BUS-U01] shows the title as a heading and, below it, the muted description', () => {
    const { container } = render(
      <SectionHeader title="Agentes">As contas de Claude Code e Codex.</SectionHeader>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex flex-col gap-2 items-start"><p class="text-lg font-bold text-text">Agentes</p><p class="text-sm font-semibold text-muted">As contas de Claude Code e Codex.</p></div>',
    );
  });

  test('[SECHDR-BUS-U02] shows only the title when there is no description', () => {
    const { container } = render(<SectionHeader title="Configurações" />);
    expect(container.innerHTML).toBe(
      '<div class="flex flex-col gap-2 items-start"><p class="text-lg font-bold text-text">Configurações</p></div>',
    );
  });
});
