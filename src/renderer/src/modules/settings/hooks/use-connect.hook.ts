import { useRef, useState } from 'react';
import type { Connection, Provider } from '../../../../../shared/schemas/connection.schema';
import { useText } from '../../language/hooks/use-text.hook';

export type ConnectState =
  | { readonly step: 'closed' }
  | { readonly step: 'starting'; readonly provider: Provider }
  | {
      readonly step: 'browser';
      readonly provider: Provider;
      readonly url: string;
      readonly needsCode: boolean;
      /** O código de uso único para digitar na página (um login por dispositivo). */
      readonly userCode?: string | undefined;
      readonly error?: string;
    }
  | { readonly step: 'failed'; readonly provider: Provider; readonly message: string };

export interface Connect {
  readonly state: ConnectState;
  /** Conecta uma conta nova do provedor: o login dele abre no navegador. */
  readonly open: (provider: Provider) => void;
  /** Entra de novo numa conta por assinatura que saiu. */
  readonly reconnect: (connection: Connection) => void;
  /** O código que o provedor mostrou no navegador, de volta para o login. */
  readonly sendCode: (code: string) => void;
  /** Fecha; um login em andamento é cancelado (e a conta que ele criou, removida). */
  readonly close: () => void;
}

/** O login que o diálogo está acompanhando: a conta e se foi ele que a criou. */
interface Flow {
  readonly id: string;
  readonly created: boolean;
}

/** A primeira etiqueta livre do provedor: "Assinatura", "Assinatura 2"… */
function nextLabel(base: string, provider: Provider, connections: readonly Connection[]): string {
  const taken = new Set(connections.filter((c) => c.provider === provider).map((c) => c.label));
  const labels = Array.from({ length: taken.size + 1 }, (_, index) =>
    index === 0 ? base : `${base} ${index + 1}`,
  );
  return labels.find((label) => !taken.has(label)) ?? base;
}

/**
 * A conexão de uma conta por assinatura: o login abre no navegador e volta sozinho (ou com o código
 * colado). `onChange` recarrega a lista de contas. A conexão por API key fica para depois.
 */
export function useConnect(connections: readonly Connection[], onChange: () => void): Connect {
  const [state, setState] = useState<ConnectState>({ step: 'closed' });
  const flow = useRef<Flow | undefined>(undefined);
  const verbo = window.verbo.connections;
  const text = useText();

  const failed = (provider: Provider, message: string) =>
    setState({ step: 'failed', provider, message });

  /** Desfaz o que o login criou (a conta nova), e avisa a lista. */
  const discard = async (current: Flow) => {
    if (current.created) await verbo.remove({ id: current.id });
    onChange();
  };

  const signIn = async (provider: Provider, current: Flow) => {
    flow.current = current;
    const started = await verbo.login({ id: current.id });
    if (flow.current !== current) return;
    if (!started.ok) {
      flow.current = undefined;
      await discard(current);
      failed(provider, started.error.message);
      return;
    }
    window.open(started.value.url, '_blank');
    setState({ step: 'browser', provider, ...started.value });
    const finished = await verbo.finish({ id: current.id });
    if (flow.current !== current) return;
    flow.current = undefined;
    if (finished.ok && finished.value.signedIn) {
      setState({ step: 'closed' });
      onChange();
      return;
    }
    await discard(current);
    failed(provider, finished.ok ? finished.value.detail : finished.error.message);
  };

  const subscribe = async (provider: Provider) => {
    setState({ step: 'starting', provider });
    const label = nextLabel(text.subscription, provider, connections);
    const added = await verbo.add({ provider, auth: 'subscription', label });
    if (!added.ok) {
      failed(provider, added.error.message);
      return;
    }
    onChange();
    await signIn(provider, { id: added.value.id, created: true });
  };

  const sendCode = async (code: string) => {
    const current = flow.current;
    if (!current) return;
    const sent = await verbo.answer({ id: current.id, code });
    if (!sent.ok)
      setState((now) => (now.step === 'browser' ? { ...now, error: sent.error.message } : now));
  };

  const close = () => {
    const current = flow.current;
    flow.current = undefined;
    setState({ step: 'closed' });
    if (current) void verbo.cancel({ id: current.id }).then(() => discard(current));
  };

  return {
    state,
    open: (provider) => void subscribe(provider),
    reconnect: (connection) => {
      setState({ step: 'starting', provider: connection.provider });
      void signIn(connection.provider, { id: connection.id, created: false });
    },
    sendCode: (code) => void sendCode(code),
    close,
  };
}
