import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import type { SignInStatus } from '../../../../../shared/schemas/connection.schema';

export interface AccountState {
  /** O status do CLI; undefined enquanto ele não respondeu. */
  readonly status: SignInStatus | undefined;
  readonly testing: boolean;
  /** Como foi o último teste: ok, ou o erro dele. */
  readonly tested:
    { readonly ok: true } | { readonly ok: false; readonly message: string } | undefined;
}

export interface Account extends AccountState {
  readonly test: () => void;
}

/**
 * Uma conta: o status dela no CLI do harness e um teste de verdade (uma pergunta curta). Conferido o
 * status, avisa `onChecked` (a conta pode ter ganhado o nome do e-mail).
 */
export function useAccount(id: string, onChecked?: () => void): Account {
  const [state, setState] = useState<AccountState>({
    status: undefined,
    testing: false,
    tested: undefined,
  });
  const checked = useEffectEvent(() => onChecked?.());
  const check = useCallback(
    () =>
      window.verbo.connections.status({ id }).then((result) =>
        setState((current) => ({
          ...current,
          status: result.ok ? result.value : { signedIn: false, detail: result.error.message },
        })),
      ),
    [id],
  );
  useEffect(() => {
    void check().then(() => checked());
  }, [check]);
  return {
    ...state,
    test: () => {
      setState((current) => ({ ...current, testing: true, tested: undefined }));
      void window.verbo.connections.test({ id }).then((result) =>
        setState((current) => ({
          ...current,
          testing: false,
          tested: result.ok ? { ok: true } : { ok: false, message: result.error.message },
        })),
      );
    },
  };
}
