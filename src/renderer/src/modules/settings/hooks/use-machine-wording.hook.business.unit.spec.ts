import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useMachineWording } from './use-machine-wording.hook';

describe('useMachineWording', () => {
  test('[USEMAC-BUS-U01] speaks English by default: states, version, code validity and pairing date', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useMachineWording());
    expect(result.current.thisMachine).toBe('This machine');
    expect(result.current.states.refused).toBe('Refused');
    expect(result.current.version('0.2.0')).toBe('Version 0.2.0');
    expect(result.current.networkOn('ws://100.64.0.2:7420')).toBe(
      'On at ws://100.64.0.2:7420: paired machines connect here.',
    );
    expect(result.current.validFor(10)).toBe('Valid once, for 10 min.');
    expect(result.current.pairedOn('2026-11-20')).toBe('Paired on 2026-11-20');
  });

  test('[USEMAC-BUS-U02] speaks Portuguese when the interface does', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useMachineWording());
    expect(result.current.thisMachine).toBe('Esta máquina');
    expect(result.current.states.offline).toBe('Fora do ar');
    expect(result.current.version('0.2.0')).toBe('Versão 0.2.0');
    expect(result.current.networkOn('ws://h:1')).toBe(
      'Ligado em ws://h:1: as máquinas pareadas se conectam aqui.',
    );
    expect(result.current.validFor(5)).toBe('Vale uma vez, por 5 min.');
    expect(result.current.pairedOn('2026-11-20')).toBe('Pareada em 2026-11-20');
    document.documentElement.lang = 'en';
  });
});
