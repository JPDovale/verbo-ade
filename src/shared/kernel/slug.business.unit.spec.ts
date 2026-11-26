import { describe, expect, test } from 'vitest';
import { slugify } from './slug';

describe('slugify', () => {
  test('[SLUG-BUS-U01] removes the accents and lowercases the text', () => {
    expect(slugify('Ação Rápida')).toBe('acao-rapida');
  });

  test('[SLUG-BUS-U02] each run of other characters becomes a single hyphen', () => {
    expect(slugify('Agent  007 / Revisor_de__Texto')).toBe('agent-007-revisor-de-texto');
  });

  test('[SLUG-BUS-U03] trims every hyphen at the edges', () => {
    expect(slugify('--  Olá, Mundo!! --')).toBe('ola-mundo');
  });

  test('[SLUG-BUS-U04] a text without letters or digits becomes empty', () => {
    expect(slugify(' -?- ')).toBe('');
  });
});
