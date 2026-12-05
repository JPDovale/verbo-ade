import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { CodeHost, CodeHostAccount } from '../../../../../shared/schemas/code-host.schema';

type AccountsState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly accounts: readonly CodeHostAccount[] }
  | { readonly status: 'failed'; readonly error: AppError };

/** O login de uma conta da hospedagem: começando, mostrando o código da página, ou o erro. */
type LoginFlow =
  | { readonly step: 'closed' }
  | { readonly step: 'starting' }
  | { readonly step: 'device'; readonly url: string; readonly code: string }
  | { readonly step: 'failed'; readonly message: string };

export interface CodeHostConnection {
  /** A hospedagem como o adapter dela a declara (`null` enquanto o servidor não disse). */
  readonly host: CodeHost | null;
  readonly state: AccountsState;
  readonly flow: LoginFlow;
  /** Conecta uma conta nova: o servidor dá o código e a página, e espera a pessoa entrar. */
  readonly connect: () => void;
  /** Fecha o login; um em andamento é cancelado (e a conta nova que ele ia criar, esquecida). */
  readonly close: () => void;
  readonly remove: (id: string) => Promise<void>;
}

/**
 * A hospedagem do código desta máquina (como o adapter a declara), as contas dela e o login de uma
 * nova, pelo fluxo de dispositivo: a janela mostra o código, a pessoa o digita na página da
 * hospedagem (aberta pelo link) e o login volta sozinho.
 */
export function useCodeHost(): CodeHostConnection {
  const [host, setHost] = useState<CodeHost | null>(null);
  const [state, setState] = useState<AccountsState>({ status: 'loading' });
  const [flow, setFlow] = useState<LoginFlow>({ step: 'closed' });
  const current = useRef<string | undefined>(undefined);
  const bridge = window.verbo.codeHost;
  const reload = useCallback(
    () =>
      window.verbo.codeHost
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
    void window.verbo.codeHost.describe({}).then((result) => {
      if (result.ok) setHost(result.value);
    });
    void reload();
  }, [reload]);

  const connect = async (): Promise<void> => {
    current.current = undefined;
    setFlow({ step: 'starting' });
    const started = await bridge.login({});
    if (!started.ok) {
      setFlow({ step: 'failed', message: started.error.message });
      return;
    }
    const { id, url, code } = started.value;
    current.current = id;
    setFlow({ step: 'device', url, code });
    const finished = await bridge.finish({ id });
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
    if (id !== undefined) void bridge.cancel({ id });
  };

  return {
    host,
    state,
    flow,
    connect: () => void connect(),
    close,
    remove: (id) => bridge.remove({ id }).then(reload),
  };
}
