import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';

import { fail, ok } from '../../../../../shared/kernel/result';
import { useVersions } from './use-versions.hook';

/** A ponte de verdade, com o processo principal respondendo sempre `answer`. */
function answering(answer: Promise<unknown>) {
  return bridgeOf(imagoContracts, () => answer);
}

describe('useVersions', () => {
  test('[USEVER-BUS-U01] starts loading and then has the versions', async () => {
    window.imago = answering(Promise.resolve(ok({ electron: '44', chrome: '140', node: '24' })));
    const { result } = renderHook(() => useVersions());
    expect(result.current).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current).toStrictEqual({
        status: 'ready',
        versions: { electron: '44', chrome: '140', node: '24' },
      }),
    );
  });

  test('[USEVER-BUS-U02] a failure of the main process becomes the failed state', async () => {
    window.imago = answering(
      Promise.resolve(fail({ code: 'runtime-unknown', message: 'Sem versões.' })),
    );
    const { result } = renderHook(() => useVersions());
    await waitFor(() =>
      expect(result.current).toStrictEqual({
        status: 'failed',
        error: { code: 'runtime-unknown', message: 'Sem versões.' },
      }),
    );
  });
});
