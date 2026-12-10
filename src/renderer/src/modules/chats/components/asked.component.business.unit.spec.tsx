import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { AskedComponent } from './asked.component';

const at = '2026-11-27T10:00:00.000Z';

describe('AskedComponent', () => {
  test('[CHAKDC-BUS-U01] a permission answered: in the frame of a message of the agent: what it asked, what it would run, and the decision', () => {
    document.documentElement.lang = 'en';
    const allowed = render(
      <AskedComponent
        event={{
          type: 'ask',
          at,
          ask: { kind: 'permission', tool: 'Bash', input: 'ls' },
          answer: { kind: 'permission', decision: 'always' },
        }}
      />,
    );
    expect(allowed.container.textContent).toBe('Allow Bash?lsAlways allowed');
    const denied = render(
      <AskedComponent
        event={{
          type: 'ask',
          at,
          ask: { kind: 'permission', tool: 'WebFetch', input: '' },
          answer: { kind: 'permission', decision: 'deny' },
        }}
      />,
    );
    expect(denied.container.textContent).toBe('Allow WebFetch?Denied');
    expect(denied.container.querySelector('span.text-danger')?.textContent).toBe('Denied');
  });

  test('[CHAKDC-BUS-U02] questions answered: each question with its answer, or none when the turn stopped first', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <AskedComponent
        event={{
          type: 'ask',
          at,
          ask: {
            kind: 'questions',
            questions: [
              { question: 'Qual banco?', header: '', options: [], multiSelect: false },
              { question: 'Qual nome?', header: '', options: [], multiSelect: false },
            ],
          },
          answer: { kind: 'questions', answers: { 'Qual banco?': 'Postgres' } },
        }}
      />,
    );
    expect(container.textContent).toBe(
      'The assistant has a questionQual banco?PostgresQual nome?No answer',
    );
  });

  test('[CHAKDC-BUS-U03] an approval answered: the branch, how many items were approved and which; none is a denial', () => {
    document.documentElement.lang = 'en';
    const ask = { kind: 'approval' as const, branch: 'feat/banco', items: ['a [r] m', 'b [r] n'] };
    const approved = render(
      <AskedComponent
        event={{ type: 'ask', at, ask, answer: { kind: 'approval', approved: ['a [r] m'] } }}
      />,
    );
    expect(approved.container.textContent).toBe(
      'Approve these changes on feat/banco?Approved 1 of 2a [r] m',
    );
    const denied = render(
      <AskedComponent
        event={{ type: 'ask', at, ask, answer: { kind: 'approval', approved: [] } }}
      />,
    );
    expect(denied.container.textContent).toBe('Approve these changes on feat/banco?Denied');
    expect(denied.container.querySelector('span.text-danger')?.textContent).toBe('Denied');
  });

  test('[CHAKDC-BUS-U04] long questions answered: the question and the answer wrap whole in paragraphs as wide as the frame; only the title is cut', () => {
    document.documentElement.lang = 'en';
    const question =
      'Em qual pasta o relatório gerado deve ficar, para a próxima execução do pipeline encontrar?';
    const answer =
      '/home/pessoa/projetos/uma-pasta-com-um-nome-muito-comprido-sem-nenhum-espaco/relatorios/final.md';
    const { container } = render(
      <AskedComponent
        event={{
          type: 'ask',
          at,
          ask: {
            kind: 'questions',
            questions: [{ question, header: '', options: [], multiSelect: false }],
          },
          answer: { kind: 'questions', answers: { [question]: answer } },
        }}
      />,
    );
    expect(Array.from(container.querySelectorAll('p'), (line) => line.textContent)).toStrictEqual([
      question,
      answer,
    ]);
    expect(container.querySelector('p')?.parentElement?.classList.contains('items-stretch')).toBe(
      true,
    );
    expect(
      Array.from(container.querySelectorAll('.truncate'), (line) => line.textContent),
    ).toStrictEqual(['The assistant has a question']);
  });

  test('[CHAKDC-BUS-U05] a question left without an answer, or with an empty one, says so in a paragraph', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <AskedComponent
        event={{
          type: 'ask',
          at,
          ask: {
            kind: 'questions',
            questions: [
              { question: 'Qual banco?', header: '', options: [], multiSelect: false },
              { question: 'Qual nome?', header: '', options: [], multiSelect: false },
            ],
          },
          answer: { kind: 'questions', answers: { 'Qual banco?': '' } },
        }}
      />,
    );
    expect(Array.from(container.querySelectorAll('p'), (line) => line.textContent)).toStrictEqual([
      'Qual banco?',
      'No answer',
      'Qual nome?',
      'No answer',
    ]);
  });

  test('[CHAKDC-BUS-U06] an approval with long items: each approved item wraps whole in a paragraph; the count stays in the line', () => {
    document.documentElement.lang = 'en';
    const items = [
      'src/renderer/src/modules/chats/components/um-arquivo-com-um-nome-muito-comprido-sem-espaco.spec.tsx [testes-preservacao] spec apagado',
      'pnpm-lock.yaml [deps] lockfile',
    ];
    const { container } = render(
      <AskedComponent
        event={{
          type: 'ask',
          at,
          ask: { kind: 'approval', branch: 'feat/banco', items },
          answer: { kind: 'approval', approved: items },
        }}
      />,
    );
    expect(
      Array.from(container.querySelectorAll('p.text-faint'), (line) => line.textContent),
    ).toStrictEqual(items);
    expect(
      Array.from(container.querySelectorAll('span'), (line) => line.textContent),
    ).toStrictEqual(['Approve these changes on feat/banco?', 'Approved 2 of 2']);
  });
});
