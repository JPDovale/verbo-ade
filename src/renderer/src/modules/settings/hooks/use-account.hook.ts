import { useCallback, useEffect, useState } from 'react';
import type { SignInStatus } from '../../../../../shared/schemas/connection.schema';

export interface AccountState {
  /** O status do CLI; undefined enquanto ele não respondeu. */
  readonly status: SignInStatus | undefined;
  readonly busy: boolean;
  /** A última notícia: a resposta do teste, o fim do login, ou o erro. */
  readonly notice: string | undefined;
}

export interface Account extends AccountState {
  readonly login: () => void;
  readonly test: () => void;
}

/** Uma conta: o status dela no CLI do harness, o login por assinatura e um teste de verdade. */
export function useAccount(id: string): Account {
  const [state, setState] = useState<AccountState>({
    status: undefined,
    busy: false,
    notice: undefined,
  });
  const check = useCallback(
    () =>
      window.imago.connections
        .status({ id })
        .then((result) =>
          setState((current) =>
            result.ok
              ? { ...current, status: result.value, busy: false }
              : { ...current, busy: false, notice: result.error.message },
          ),
        ),
    [id],
  );
  useEffect(() => {
    void check();
  }, [check]);
  const run = (work: () => Promise<string>) => {
    setState((current) => ({ ...current, busy: true, notice: undefined }));
    void work().then((notice) => {
      setState((current) => ({ ...current, notice }));
      return check();
    });
  };
  return {
    ...state,
    login: () =>
      run(() =>
        window.imago.connections
          .login({ id })
          .then((result) => (result.ok ? result.value.detail : result.error.message)),
      ),
    test: () =>
      run(() =>
        window.imago.connections
          .test({ id })
          .then((result) => (result.ok ? `Resposta: ${result.value.reply}` : result.error.message)),
      ),
  };
}
