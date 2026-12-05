import { testsEvents } from '../../../../../shared/contracts/tests.contract';
import { useLogText } from '../../../shared/hooks/use-log-text.hook';

/**
 * A saída de uma execução de testes: lida ao abrir e, enquanto ela anda, a partir do fim a cada
 * `tests:wrote` dela (e quando ela muda, o fim incluído).
 */
export function useTestLog(id: string): string {
  return useLogText(
    `tests/log/${id}`,
    (from) => window.verbo.tests.log(from === undefined ? { id } : { id, from }),
    [
      { channel: testsEvents.wrote.channel, when: (data) => data.id === id },
      { channel: testsEvents.changed.channel, when: (data) => data.id === id },
    ],
  );
}
