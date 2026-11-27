import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { AskedComponent } from './asked.component';

const at = '2026-11-27T10:00:00.000Z';

describe('AskedComponent', () => {
  test('[CHAKDC-BUS-U01] a permission answered: the tool, what it would run, and the decision', () => {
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
    expect(allowed.container.textContent).toBe('Bash · lsAlways allowed');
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
    expect(denied.container.textContent).toBe('WebFetchDenied');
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
    expect(container.textContent).toBe('Qual banco?PostgresQual nome?No answer');
  });
});
