import { useEffect, useState } from 'react';
import type { systemContract } from '../../../../../shared/contracts/system.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import type { AppError } from '../../../../../shared/kernel/error';

export type VersionsState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly versions: OutputOf<typeof systemContract.versions> }
  | { readonly status: 'failed'; readonly error: AppError };

/** As versões do runtime, pedidas ao processo principal pela ponte. */
export function useVersions(): VersionsState {
  const [state, setState] = useState<VersionsState>({ status: 'loading' });
  useEffect(() => {
    void window.imago.system
      .versions({})
      .then((result) =>
        setState(
          result.ok
            ? { status: 'ready', versions: result.value }
            : { status: 'failed', error: result.error },
        ),
      );
  }, []);
  return state;
}
