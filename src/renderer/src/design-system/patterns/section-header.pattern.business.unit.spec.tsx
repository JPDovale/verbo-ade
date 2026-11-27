import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { SectionHeader } from './section-header.pattern';

describe('SectionHeader', () => {
  test('[SECHDR-BUS-U01] shows the title as a heading and, below it, the small faint line', () => {
    const { container } = render(
      <SectionHeader title="Agentes">As contas de Claude Code e Codex.</SectionHeader>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex flex-col gap-1 items-start"><p class="text-base font-semibold text-text">Agentes</p><p class="text-xs text-faint">As contas de Claude Code e Codex.</p></div>',
    );
  });

  test('[SECHDR-BUS-U02] shows only the title when there is no line', () => {
    const { container } = render(<SectionHeader title="Configurações" />);
    expect(container.innerHTML).toBe(
      '<div class="flex flex-col gap-1 items-start"><p class="text-base font-semibold text-text">Configurações</p></div>',
    );
  });
});
