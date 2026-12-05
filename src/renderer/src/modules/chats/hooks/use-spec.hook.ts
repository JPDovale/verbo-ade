import { useState } from 'react';
import { chatsEvents, type chatsContract } from '../../../../../shared/contracts/chats.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Result } from '../../../../../shared/kernel/result';
import type { ExecutionSpec } from '../../../../../shared/schemas/spec.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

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

function resourceOf(chat: string, version: number | undefined): Resource<SpecState> {
  return {
    load: () =>
      window.verbo.chats
        .spec(version === undefined ? { id: chat } : { id: chat, version })
        .then(stateOf),
    watch: [{ channel: chatsEvents.specified.channel }],
  };
}

/**
 * A spec da execução do chat (a do agente que recebeu a tarefa, que vale para os que ele chamou): a
 * versão pedida (sem ela, a atual), relida quando o especificador grava uma versão
 * (`chats:specified`). Outra versão do mesmo chat mostra a anterior até chegar (as abas não somem);
 * outro chat começa lendo.
 */
export function useSpec(chat: string, version?: number): SpecState {
  const key = `chats/spec/${chat}/${version ?? 'current'}`;
  const value = useResources([key], () => resourceOf(chat, version)).values.get(key);
  // A última que chegou (de qualquer versão), guardada no próprio render: a outra versão a mostra
  // até chegar.
  const [shown, setShown] = useState<{ readonly chat: string; readonly state: SpecState }>();
  if (value !== undefined && (shown?.chat !== chat || shown.state !== value))
    setShown({ chat, state: value });
  return value ?? (shown?.chat === chat ? shown.state : { status: 'loading' });
}
