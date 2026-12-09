import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ContextComponent, type AgentContext } from './context.component';

const AT = '2026-12-02T12:00:00.000Z';

/** O líder, com a janela dividida em partes, e o agente que ele chamou, que roda no Codex (só o total). */
const contexts: AgentContext[] = [
  {
    chat: 'lider',
    context: {
      at: AT,
      used: 50_000,
      limit: 200_000,
      parts: [
        { part: 'system', tokens: 15_000 },
        { part: 'mcp', tokens: 5000 },
        { part: 'messages', tokens: 30_000 },
        { part: 'buffer', tokens: 33_000 },
      ],
    },
  },
  { chat: 'revisor', context: { at: AT, used: 12_000, limit: 400_000 } },
];

const NAMES = new Map([
  ['lider', 'Líder'],
  ['revisor', 'Revisor'],
]);

describe('ContextComponent', () => {
  test('[CONTEX-BUS-U01] in a room each agent starts folded, with the share in use; opened, the bar and each part with its tokens', () => {
    document.documentElement.lang = 'en';
    const view = within(
      render(
        <ContextComponent
          contexts={contexts}
          face={(chat) => <i data-face={chat} />}
          nameOf={(chat) => NAMES.get(chat)}
        />,
      ).container,
    );
    expect(view.getByText('Context window').textContent).toBe('Context window');
    expect(view.queryAllByRole('img')).toStrictEqual([]);
    expect(view.getByText('12K / 400K · 3%').textContent).toBe('12K / 400K · 3%');
    fireEvent.click(view.getByRole('button', { name: 'Líder' }));
    fireEvent.click(view.getByRole('button', { name: 'Revisor' }));
    expect(
      view.getAllByRole('img').flatMap((bar) => bar.getAttribute('aria-label') ?? []),
    ).toStrictEqual([
      'Líder: 50K / 200K · 25%',
      'System',
      'MCP',
      'Messages',
      'Compaction reserve',
      'Free',
      'Revisor: 12K / 400K · 3%',
    ]);
    expect(view.getByText('Líder').textContent).toBe('Líder');
    expect(view.getByText('Revisor').textContent).toBe('Revisor');
    const rows = view.getAllByText(/^(?:System|MCP|Messages|Compaction reserve|Free)$/, {
      selector: 'span',
    });
    expect(
      rows.map((row) => [row.textContent, row.nextElementSibling?.nextElementSibling?.textContent]),
    ).toStrictEqual([
      ['System', '15K'],
      ['MCP', '5K'],
      ['Messages', '30K'],
      ['Compaction reserve', '33K'],
      ['Free', '117K'],
    ]);
  });

  test('[CONTEX-BUS-U02] without any window there is no section; without the size of the window, only the tokens in use', () => {
    document.documentElement.lang = 'pt';
    expect(render(<ContextComponent contexts={[]} />).container.innerHTML).toBe('');
    const view = within(
      render(<ContextComponent contexts={[{ chat: 'solto', context: { at: AT, used: 900 } }]} />)
        .container,
    );
    expect(view.getByText('Janela de contexto').textContent).toBe('Janela de contexto');
    expect(view.getByRole('img').getAttribute('aria-label')).toBe('solto: 900');
  });

  test('[CONTEX-BUS-U03] a reading with no parts (from the middle of the turn) shows only the bar, with nothing written; an agent with no reading yet says it arrives when its turn ends', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <ContextComponent
        contexts={[
          { chat: 'lider', context: { at: AT, used: 60_000, limit: 200_000, live: true } },
          { chat: 'revisor', context: { at: AT, used: 12_000 } },
          { chat: 'novo' },
        ]}
        nameOf={(chat) => NAMES.get(chat)}
      />,
    );
    expect(container.textContent).toBe('Context windowLíder60K / 200K · 30%Revisor12Knovo');
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Líder' }));
    fireEvent.click(view.getByRole('button', { name: 'Revisor' }));
    fireEvent.click(view.getByRole('button', { name: 'novo' }));
    expect(container.textContent).toBe(
      'Context windowLíder60K / 200K · 30%Líder: 60K / 200K · 30%' +
        'Revisor12KRevisor: 12K' +
        'novoNo reading yet: it arrives when its turn ends.',
    );
  });
});
