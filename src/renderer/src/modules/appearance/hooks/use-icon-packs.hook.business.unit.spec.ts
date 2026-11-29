import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useIconPacks } from './use-icon-packs.hook';

const BUILT_IN = ['Eclipse', 'Estrela', 'Constelação', 'Neon', 'Pixel', 'Planeta', 'Terminal'];

/** A ponte de verdade, com o processo principal respondendo o mesmo a tudo. */
function mainAnswering(answer: unknown): void {
  window.verbo = bridgeOf(verboContracts, () => Promise.resolve(answer));
}

const OWN = '<svg xmlns="http://www.w3.org/2000/svg" data-name="Bolinha"/>';
const PLAIN = '<svg xmlns="http://www.w3.org/2000/svg"/>';

describe('useIconPacks', () => {
  test('[USEICO-BUS-U01] offers the packs of the app, each one an SVG that names itself', () => {
    mainAnswering(ok({ packs: [] }));
    const { result } = renderHook(() => useIconPacks());
    expect(result.current.map((pack) => pack.name)).toStrictEqual(BUILT_IN);
    expect(
      result.current.map((pack) =>
        new DOMParser()
          .parseFromString(pack.source, 'image/svg+xml')
          .documentElement.getAttribute('data-name'),
      ),
    ).toStrictEqual(BUILT_IN);
  });

  test('[USEICO-BUS-U02] then the packs of the user: the name they give or the id, leaving out what is not SVG and what takes the id of a built-in', async () => {
    mainAnswering(
      ok({
        packs: [
          { id: 'bolinha', source: OWN },
          { id: 'sem-nome', source: PLAIN },
          { id: 'quebrado', source: '<html></html>' },
          { id: 'eclipse', source: OWN },
        ],
      }),
    );
    const { result } = renderHook(() => useIconPacks());
    await waitFor(() => expect(result.current).toHaveLength(9));
    expect(result.current.slice(7)).toStrictEqual([
      { id: 'bolinha', name: 'Bolinha', source: OWN },
      { id: 'sem-nome', name: 'sem-nome', source: PLAIN },
    ]);
  });

  test('[USEICO-BUS-U03] a failed read keeps the packs of the app', async () => {
    mainAnswering(fail({ code: 'unreadable', message: 'Sem pasta.' }));
    const { result } = renderHook(() => useIconPacks());
    await act(() => Promise.resolve());
    expect(result.current.map((pack) => pack.name)).toStrictEqual(BUILT_IN);
  });
});
