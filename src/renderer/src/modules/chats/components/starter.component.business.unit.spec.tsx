import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { StarterComponent } from './starter.component';

describe('StarterComponent', () => {
  test('[CHSTRC-BUS-U01] greets a new chat with a title and where its history goes', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<StarterComponent />);
    expect(container.innerHTML).toBe(
      '<div class="flex flex-col gap-1 items-center"><p class="text-base font-semibold text-text">A chat of its own</p><p class="text-xs text-faint">Talk straight to Claude Code or Codex, without an agent. The whole history is saved in ~/.verbo-ade/chats.</p></div>',
    );
  });

  test('[CHSTRC-BUS-U02] speaks the language of the interface', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(<StarterComponent />);
    expect(container.textContent).toBe(
      'Um chat avulsoConverse direto com o Claude Code ou o Codex, sem agente. O histórico inteiro fica em ~/.verbo-ade/chats.',
    );
    document.documentElement.lang = 'en';
  });
});
