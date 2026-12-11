import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Answer } from '../../../../../shared/schemas/chat.schema';
import { AskComponent } from './ask.component';

/** O pedido na tela, com as respostas anotadas. */
function asked(pending: Parameters<typeof AskComponent>[0]['pending']) {
  document.documentElement.lang = 'en';
  const answers: Answer[] = [];
  const { container } = render(
    <AskComponent onAnswer={(answer) => answers.push(answer)} pending={pending} />,
  );
  return { view: within(container), container, answers };
}

describe('AskComponent', () => {
  test('[CHASKC-BUS-U01] a permission shows the tool, what it will run and why; each button answers', () => {
    const { view, container, answers } = asked({
      id: 'ask-1',
      ask: { kind: 'permission', tool: 'Bash', input: 'rm -rf build', reason: 'Limpar a pasta' },
    });
    expect(container.textContent).toBe(
      'Allow Bash?rm -rf buildLimpar a pastaDenyAlways allow in this chatAllow',
    );
    expect(container.querySelector('pre')?.textContent).toBe('rm -rf build');
    fireEvent.click(view.getByText('Allow'));
    fireEvent.click(view.getByText('Always allow in this chat'));
    fireEvent.click(view.getByText('Deny'));
    expect(answers).toStrictEqual([
      { kind: 'permission', decision: 'allow' },
      { kind: 'permission', decision: 'always' },
      { kind: 'permission', decision: 'deny' },
    ]);
  });

  test('[CHASKC-BUS-U02] a permission without input nor reason shows only the title and the buttons', () => {
    const { container } = asked({
      id: 'ask-2',
      ask: { kind: 'permission', tool: 'WebFetch', input: '' },
    });
    expect(container.querySelector('pre')).toBeNull();
    expect(container.textContent).toBe('Allow WebFetch?DenyAlways allow in this chatAllow');
  });

  test('[CHASKC-BUS-U03] questions offer their options; reply sends every answer once all have one', () => {
    const { view, answers } = asked({
      id: 'ask-3',
      ask: {
        kind: 'questions',
        questions: [
          {
            question: 'Qual banco?',
            header: 'Banco',
            options: [
              { label: 'Postgres', description: 'Relacional' },
              { label: 'SQLite', description: '' },
            ],
            multiSelect: false,
          },
          {
            question: 'Quais recursos?',
            header: '',
            options: [
              { label: 'Login', description: '' },
              { label: 'Busca', description: '' },
            ],
            multiSelect: true,
          },
        ],
      },
    });
    const reply = view.getByRole('button', { name: 'Reply' });
    expect(reply.hasAttribute('disabled')).toBe(true);
    fireEvent.click(view.getByText('Postgres'));
    expect(view.getByText('Postgres').closest('button')?.getAttribute('aria-pressed')).toBe('true');
    expect(reply.hasAttribute('disabled')).toBe(true);
    fireEvent.click(view.getByText('Login'));
    fireEvent.click(view.getByText('Busca'));
    fireEvent.click(reply);
    expect(answers).toStrictEqual([
      {
        kind: 'questions',
        answers: { 'Qual banco?': 'Postgres', 'Quais recursos?': 'Login, Busca' },
      },
    ]);
  });

  test('[CHASKC-BUS-U04] writing an answer is the last option: chosen, it opens a text area that takes the place of the options', () => {
    const { view, answers } = asked({
      id: 'ask-4',
      ask: {
        kind: 'questions',
        questions: [{ question: 'Qual nome?', header: '', options: [], multiSelect: false }],
      },
    });
    expect(view.queryByRole('textbox')).toBeNull();
    fireEvent.click(view.getByRole('button', { name: /Another answer/ }));
    fireEvent.change(view.getByRole('textbox', { name: 'Another answer' }), {
      target: { value: 'loja' },
    });
    fireEvent.click(view.getByRole('button', { name: 'Reply' }));
    expect(answers).toStrictEqual([{ kind: 'questions', answers: { 'Qual nome?': 'loja' } }]);
  });

  test('[CHASKC-BUS-U05] an approval shows the branch, why and every item checked; only what stays checked is approved, deny approves nothing', () => {
    const items = ['a.spec.ts [testes-preservacao] spec apagado', 'pnpm-lock.yaml [deps] lockfile'];
    const { view, container, answers } = asked({
      id: 'ask-3',
      ask: { kind: 'approval', branch: 'feat/banco', items, reason: 'A spec manda apagar.' },
    });
    expect(container.textContent).toBe(
      [
        'Approve these changes on feat/banco?',
        'A spec manda apagar.',
        ...items,
        'Only what you check is approved, and only on this branch. New items will need a new approval.',
        'Deny',
        'Approve',
      ].join(''),
    );
    expect(
      view.getAllByRole('button', { pressed: true }).map((button) => button.textContent),
    ).toStrictEqual(items);
    fireEvent.click(view.getByText('pnpm-lock.yaml [deps] lockfile'));
    fireEvent.click(view.getByText('Approve'));
    fireEvent.click(view.getByText('Deny'));
    expect(answers).toStrictEqual([
      { kind: 'approval', approved: ['a.spec.ts [testes-preservacao] spec apagado'] },
      { kind: 'approval', approved: [] },
    ]);
    fireEvent.click(view.getByText('a.spec.ts [testes-preservacao] spec apagado'));
    expect(view.getByText('Approve').closest('button')?.disabled).toBe(true);
  });

  test('[CHASKC-BUS-U06] a long question wraps whole in a paragraph, with its label, in a stack as wide as the frame', () => {
    const question =
      'Em qual pasta o relatório deve ficar? /home/pessoa/projetos/uma-pasta-com-um-nome-muito-comprido-sem-nenhum-espaco/relatorios';
    const { view } = asked({
      id: 'ask-6',
      ask: {
        kind: 'questions',
        questions: [
          {
            question,
            header: 'Pasta',
            options: [{ label: 'Relatórios', description: '' }],
            multiSelect: false,
          },
        ],
      },
    });
    const text = view.getByText(question);
    expect(text.tagName).toBe('P');
    expect(view.getByText('Pasta').parentElement).toBe(text.parentElement);
    expect(text.parentElement?.classList.contains('items-stretch')).toBe(true);
  });
});
