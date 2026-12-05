import { sandboxesEvents } from '../../../../../shared/contracts/sandboxes.contract';
import { useLogText } from '../../../shared/hooks/use-log-text.hook';

/** O que a aplicação de um sandbox escreveu, relido a partir do fim a cada `sandboxes:wrote` dele. */
export function useLog(id: string): string {
  return useLogText(
    `sandboxes/log/${id}`,
    (from) => window.verbo.sandboxes.log(from === undefined ? { id } : { id, from }),
    [{ channel: sandboxesEvents.wrote.channel, when: (data) => data.id === id }],
  );
}
