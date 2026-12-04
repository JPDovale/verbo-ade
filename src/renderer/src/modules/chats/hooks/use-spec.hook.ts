import { useEffect, useState } from 'react';
import type { chatsContract } from '../../../../../shared/contracts/chats.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Result } from '../../../../../shared/kernel/result';
import type { ExecutionSpec } from '../../../../../shared/schemas/spec.schema';

/** De quanto em quanto tempo a spec é relida (o especificador grava versões no meio da execução). */
const POLL_MS = 5000;

/** A spec da execução de um chat: lendo, sem spec, a versão pedida ou por que não veio. */
export type SpecState =
  | { readonly status: 'loading' }
  | { readonly status: 'none' }
  | { readonly status: 'ready'; readonly spec: ExecutionSpec }
  | { readonly status: 'failed'; readonly message: string };

function stateOf(read: Result<OutputOf<typeof chatsContract.spec>, AppError>): SpecState {
  if (!read.ok) return { status: 'failed', message: read.error.message };
  return read.value === null ? { status: 'none' } : { status: 'ready', spec: read.value };
}

/**
 * A spec da execução do chat (a do agente que recebeu a tarefa, que vale para os que ele chamou): a
 * versão pedida (sem ela, a atual), relida a cada `poll` milissegundos (5 s) enquanto quem mostra
 * estiver na tela. Outra versão do mesmo chat mostra a anterior até chegar (as abas não somem);
 * outro chat começa lendo.
 */
export function useSpec(chat: string, version?: number, poll = POLL_MS): SpecState {
  const [read, setRead] = useState<{ readonly chat: string; readonly state: SpecState }>();
  useEffect(() => {
    let live = true;
    const load = (): void => {
      const input = version === undefined ? { id: chat } : { id: chat, version };
      void window.verbo.chats.spec(input).then((answer) => {
        if (live) setRead({ chat, state: stateOf(answer) });
      });
    };
    load();
    const timer = setInterval(load, poll);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [chat, version, poll]);
  return read?.chat === chat ? read.state : { status: 'loading' };
}
