import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useWording } from './use-wording.hook';

/**
 * O nome de quem pediu uma execução, no idioma da interface: a pessoa; o agente do chat (pelo nome
 * dele, entre os dados); o slug que a execução guardou; ou, sem nada, um chat.
 */
export function useAskerName(agents: readonly Agent[]): (run: TestRun) => string {
  const { board } = useWording();
  return (run) => {
    if (run.requester === null) return board.you;
    return agents.find((one) => one.slug === run.agent)?.name ?? run.agent ?? board.aChat;
  };
}
