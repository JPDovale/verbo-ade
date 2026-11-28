import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { GithubAccount } from '../../../../../shared/schemas/github.schema';

type AccountsState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly accounts: readonly GithubAccount[] }
  | { readonly status: 'failed'; readonly error: AppError };

/** O login de uma conta do GitHub: começando, mostrando o código da página, ou o erro. */
type GithubFlow =
  | { readonly step: 'closed' }
  | { readonly step: 'starting' }
  | { readonly step: 'device'; readonly url: string; readonly code: string }
  | { readonly step: 'failed'; readonly message: string };

export interface Github {
  readonly state: AccountsState;
  readonly flow: GithubFlow;
  /** Conecta uma conta nova: o servidor dá o código e a página do GitHub, e espera a pessoa entrar. */
  readonly connect: () => void;
  /** Fecha o login; um em andamento é cancelado (e a conta nova que ele ia criar, esquecida). */
  readonly close: () => void;
  readonly remove: (id: string) => Promise<void>;
}

/**
 * As contas do GitHub desta máquina e o login de uma nova, pelo fluxo de dispositivo: a janela
 * mostra o código, a pessoa o digita na página do GitHub (aberta pelo link) e o login volta sozinho.
 */
export function useGithub(): Github {
  const [state, setState] = useState<AccountsState>({ status: 'loading' });
  const [flow, setFlow] = useState<GithubFlow>({ step: 'closed' });
  const current = useRef<string | undefined>(undefined);
  const github = window.verbo.github;
  const reload = useCallback(
    () =>
      window.verbo.github
        .list({})
        .then((result) =>
          setState(
            result.ok
              ? { status: 'ready', accounts: result.value.accounts }
              : { status: 'failed', error: result.error },
          ),
        ),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);

  const connect = async (): Promise<void> => {
    current.current = undefined;
    setFlow({ step: 'starting' });
    const started = await github.login({});
    if (!started.ok) {
      setFlow({ step: 'failed', message: started.error.message });
      return;
    }
    const { id, url, code } = started.value;
    current.current = id;
    setFlow({ step: 'device', url, code });
    const finished = await github.finish({ id });
    if (current.current !== id) return;
    current.current = undefined;
    if (finished.ok && finished.value.signedIn) {
      setFlow({ step: 'closed' });
      await reload();
      return;
    }
    setFlow({
      step: 'failed',
      message: finished.ok ? finished.value.detail : finished.error.message,
    });
  };

  const close = (): void => {
    const id = current.current;
    current.current = undefined;
    setFlow({ step: 'closed' });
    if (id !== undefined) void github.cancel({ id });
  };

  return {
    state,
    flow,
    connect: () => void connect(),
    close,
    remove: (id) => github.remove({ id }).then(reload),
  };
}
