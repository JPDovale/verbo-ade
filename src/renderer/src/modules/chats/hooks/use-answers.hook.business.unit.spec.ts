import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useAnswers } from './use-answers.hook';

const database = {
  question: 'Qual banco?',
  header: 'Banco',
  options: [
    { label: 'Postgres', description: '' },
    { label: 'SQLite', description: '' },
  ],
  multiSelect: false,
};
const features = {
  question: 'Quais recursos?',
  header: 'Recursos',
  options: [
    { label: 'Login', description: '' },
    { label: 'Busca', description: '' },
  ],
  multiSelect: true,
};

describe('useAnswers', () => {
  test('[CHANSK-BUS-U01] one option per single question, several toggled on a multiple one; complete when all have an answer', () => {
    const { result } = renderHook(() => useAnswers([database, features]));
    expect(result.current.complete).toBe(false);
    act(() => result.current.choose(database, 'Postgres'));
    act(() => result.current.choose(database, 'SQLite'));
    act(() => result.current.choose(features, 'Login'));
    act(() => result.current.choose(features, 'Busca'));
    expect(result.current.answers).toStrictEqual({
      'Qual banco?': 'SQLite',
      'Quais recursos?': 'Login, Busca',
    });
    expect(result.current.complete).toBe(true);
    act(() => result.current.choose(features, 'Login'));
    act(() => result.current.choose(features, 'Busca'));
    expect(result.current.chosen).toStrictEqual({
      'Qual banco?': ['SQLite'],
      'Quais recursos?': [],
    });
    expect(result.current.complete).toBe(false);
  });

  test('[CHANSK-BUS-U02] a written answer takes the place of the options, and choosing again closes it', () => {
    const { result } = renderHook(() => useAnswers([database]));
    act(() => result.current.choose(database, 'Postgres'));
    act(() => result.current.write(database, 'MySQL'));
    expect(result.current.answers).toStrictEqual({ 'Qual banco?': 'MySQL' });
    expect(result.current.chosen).toStrictEqual({ 'Qual banco?': [] });
    act(() => result.current.choose(database, 'SQLite'));
    expect(result.current.other).toStrictEqual({});
    expect(result.current.answers).toStrictEqual({ 'Qual banco?': 'SQLite' });
  });

  test('[CHANSK-BUS-U03] choosing to write opens an empty answer, which does not count until written', () => {
    const { result } = renderHook(() => useAnswers([database]));
    act(() => result.current.choose(database, 'Postgres'));
    act(() => result.current.write(database, ''));
    expect(result.current.other).toStrictEqual({ 'Qual banco?': '' });
    expect(result.current.chosen).toStrictEqual({ 'Qual banco?': [] });
    expect(result.current.complete).toBe(false);
  });
});
