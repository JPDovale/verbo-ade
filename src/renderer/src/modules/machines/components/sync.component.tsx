import type { ReactElement } from 'react';
import type { MachineSync } from '../../../../../shared/schemas/remote.schema';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useFormats, type Formats } from '../../language/hooks/use-formats.hook';
import type { Machine } from '../hooks/use-fleet.hook';
import { useWording, type Wording } from '../hooks/use-wording.hook';

export interface SyncProps {
  /** Uma remota conectada, com o estado da sincronização dela. */
  readonly machine: Machine;
}

/** Quanto do download já veio: a porcentagem, com o tamanho; só os bytes, sem ele. */
function doneOf(sync: MachineSync, formats: Formats): string | null {
  if (sync.received === null) return null;
  if (sync.total === null || sync.total === 0) return formats.memory(sync.received);
  return formats.percent(sync.received / sync.total);
}

/** A frase de cada estado; em `manual` e `unavailable`, nenhuma (quem fala é o aviso de versão). */
function phraseOf(sync: MachineSync, wording: Wording, formats: Formats): string | null {
  switch (sync.state) {
    case 'current':
      return wording.sync.current;
    case 'syncing':
      return wording.sync.syncing(sync.version);
    case 'downloading':
      return wording.sync.downloading(sync.version, doneOf(sync, formats));
    case 'waiting':
      return wording.sync.waiting(sync.version);
    case 'failed':
      return wording.sync.failed(sync.version);
    default:
      return null;
  }
}

/**
 * O motivo da falha (a disputa diz a versão que o servidor de lá tem agora) e o de não sincronizar;
 * nos outros estados, nenhum.
 */
function reasonOf(machine: Machine, sync: MachineSync, wording: Wording): string | null {
  if (sync.state !== 'failed' && sync.state !== 'unavailable') return null;
  if (sync.reason === 'contested') return wording.contested(machine.server?.version ?? '');
  return wording.syncReasons[sync.reason ?? ''] ?? wording.syncOther;
}

/**
 * Como o servidor de uma remota está com a versão deste app, numa frase (em dia, instalando,
 * baixando com quanto já veio, esperando os turnos de lá para reiniciar, ou a falha) e, embaixo, o
 * motivo da falha ou o de ele não se sincronizar. Sem nada a dizer, nada aparece.
 */
export function SyncComponent({ machine }: SyncProps): ReactElement | null {
  const wording = useWording();
  const formats = useFormats();
  const sync = machine.sync;
  if (sync === undefined) return null;
  const phrase = phraseOf(sync, wording, formats);
  const reason = reasonOf(machine, sync, wording);
  if (phrase === null && reason === null) return null;
  return (
    <Stack align="stretch" fill gap="hair">
      {phrase !== null && (
        <Text size="small" tone={sync.state === 'failed' ? 'danger' : 'muted'}>
          {phrase}
        </Text>
      )}
      {reason !== null && (
        <Text size="small" tone="faint">
          {reason}
        </Text>
      )}
    </Stack>
  );
}
