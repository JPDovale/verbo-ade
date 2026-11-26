import { describe, expect, test } from 'vitest';
import { describeIssues } from './issues';

describe('describeIssues', () => {
  test('[ISSUES-BUS-U01] each issue is its dotted path and message, joined by semicolons', () => {
    expect(
      describeIssues({
        issues: [
          { path: ['agents', 0, 'name'], message: 'Required' },
          { path: [Symbol('key')], message: 'Too long' },
        ],
      }),
    ).toBe('agents.0.name: Required; Symbol(key): Too long');
  });

  test('[ISSUES-BUS-U02] an issue without a path is at the root', () => {
    expect(describeIssues({ issues: [{ path: [], message: 'Expected object' }] })).toBe(
      '(raiz): Expected object',
    );
  });

  test('[ISSUES-BUS-U03] without issues the sentence is empty', () => {
    expect(describeIssues({ issues: [] })).toBe('');
  });
});
