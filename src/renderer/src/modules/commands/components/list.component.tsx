import type { ReactElement } from 'react';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { CommandLane, QueuedCommand } from '../../../../../shared/schemas/command.schema';
import { useWording } from '../hooks/use-wording.hook';

/**
 * Um comando da fila: o ícone (rodando ou esperando), o texto, a pasta onde roda e, esperando só o
 * limite de comandos da máquina, a marca dela.
 */
function Command({
  command,
  running,
}: {
  readonly command: QueuedCommand;
  readonly running: boolean;
}): ReactElement {
  const wording = useWording();
  return (
    <Stack align="center" direction="row" gap="small">
      <Icon name={running ? 'test' : 'queued'} size="tiny" tone={running ? 'accent' : 'faint'} />
      <Stack align="start" gap="none">
        <Text inline numeric size="small">
          {command.command}
        </Text>
        <Text inline size="small" tone="faint">
          {command.cwd}
        </Text>
      </Stack>
      {command.waitsFor === 'machine' && (
        <Text inline size="small" tone="faint">
          {wording.machine}
        </Text>
      )}
    </Stack>
  );
}

/** Os comandos da fila de um projeto: os que rodam e, embaixo, os que esperam, na ordem da vez. */
export function ListComponent({ lane }: { readonly lane: CommandLane }): ReactElement {
  const wording = useWording();
  if (lane.running.length === 0 && lane.waiting.length === 0)
    return (
      <Text size="small" tone="faint">
        {wording.idle}
      </Text>
    );
  return (
    <Stack align="stretch" gap="small">
      {lane.running.map((command) => (
        <Command command={command} key={command.id} running />
      ))}
      {lane.waiting.map((command) => (
        <Command command={command} key={command.id} running={false} />
      ))}
    </Stack>
  );
}
