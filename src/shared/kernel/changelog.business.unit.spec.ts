import { describe, expect, test } from 'vitest';
import { changelog } from './changelog';

const FILE = [
  '# Novidades',
  '',
  'O que mudou em cada versão.',
  '',
  '## 0.0.2 — 2026-12-09',
  '',
  '### Correções',
  '- O servidor volta sozinho.',
  '',
  '## 0.0.1 - 2026-12-01',
  '',
  'Primeira versão.',
  '',
].join('\n');

describe('changelog', () => {
  test('[CHANGE-BUS-U01] each version heading opens a release, newest first, with the text up to the next', () => {
    expect(changelog(FILE)).toStrictEqual([
      { version: '0.0.2', date: '2026-12-09', notes: '### Correções\n- O servidor volta sozinho.' },
      { version: '0.0.1', date: '2026-12-01', notes: 'Primeira versão.' },
    ]);
  });

  test('[CHANGE-BUS-U02] a release without a date, a pre-release and Windows line breaks are read too', () => {
    expect(changelog('## 0.1.0-beta.1\r\n- Teste.\r\n## 0.0.9\r\n')).toStrictEqual([
      { version: '0.1.0-beta.1', date: null, notes: '- Teste.' },
      { version: '0.0.9', date: null, notes: '' },
    ]);
  });

  test('[CHANGE-BUS-U03] without version headings there is no release; other level-2 headings are text', () => {
    expect(changelog('# Novidades\n\nNada ainda.\n')).toStrictEqual([]);
    expect(changelog('## 1.0.0\n## Notas\n- a')).toStrictEqual([
      { version: '1.0.0', date: null, notes: '## Notas\n- a' },
    ]);
  });
});
