import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Machine } from '../../machines/hooks/use-fleet.hook';
import { useFit } from './use-fit.hook';

const server = { id: 'srv-1', name: 'notebook', version: '0.0.6', build: 'abc' };

const local: Machine = {
  id: 'local',
  name: 'notebook',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server,
};

/** Uma máquina remota conectada, com o id e o nome dados. */
function remote(id: string, name: string, extra: Partial<Machine> = {}): Machine {
  return { ...local, id, name, local: false, address: `ana@${id}`, ...extra };
}

const TWO: readonly Machine[] = [local, remote('fazenda', 'Fazenda')];

/** O começo da versão nova da fazenda: quanto já chegou dela. */
function downloading(received: number): Machine['sync'] {
  return { state: 'downloading', version: '0.1.0', received, total: 900, reason: null };
}

describe('useFit', () => {
  test('[USEFIT-BUS-U01] everything shows before any measure; each measure that does not fit takes one step, in order', () => {
    const { result } = renderHook(() =>
      useFit([
        { id: 'local', name: 'notebook' },
        { id: 'fazenda', name: 'Fazenda' },
      ]),
    );
    const before = result.current.step;
    act(() => result.current.onFit(450, 700));
    const first = result.current.step;
    act(() => result.current.onFit(450, 600));
    expect([before, first, result.current.step]).toStrictEqual(['full', 'nameless', 'countless']);
  });

  test('[USEFIT-BUS-U02] a new list with the same machines (another connection, the version on its way) keeps the step, and more than three always go to the popover', () => {
    const { result, rerender } = renderHook(({ list }) => useFit(list), {
      initialProps: { list: TWO },
    });
    act(() => result.current.onFit(450, 700));
    rerender({ list: [local, remote('fazenda', 'Fazenda', { state: 'connecting' })] });
    rerender({ list: [local, remote('fazenda', 'Fazenda', { sync: downloading(100) })] });
    rerender({ list: [local, remote('fazenda', 'Fazenda', { sync: downloading(400) })] });
    const renewed = result.current.step;
    rerender({ list: [...TWO, remote('nuvem', 'Nuvem'), remote('porao', 'Porão')] });
    expect([renewed, result.current.step]).toStrictEqual(['nameless', 'crowded']);
  });

  test('[USEFIT-BUS-U03] a machine renamed or removed forgets the widths: everything shows again', () => {
    const { result, rerender } = renderHook(({ list }) => useFit(list), {
      initialProps: { list: TWO },
    });
    act(() => result.current.onFit(450, 700));
    const shrunk = result.current.step;
    rerender({ list: [local, remote('fazenda', 'Fazenda de build')] });
    const renamed = result.current.step;
    act(() => result.current.onFit(450, 700));
    rerender({ list: [local] });
    expect([shrunk, renamed, result.current.step]).toStrictEqual(['nameless', 'full', 'full']);
  });
});
