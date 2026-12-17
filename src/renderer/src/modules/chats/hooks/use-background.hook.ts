import { useCallback } from 'react';
import { commandsEvents } from '../../../../../shared/contracts/commands.contract';
import { remotesEvents } from '../../../../../shared/contracts/remotes.contract';
import type { BackgroundCommand } from '../../../../../shared/schemas/command.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

/** A chave do nome da máquina em foco no store dos recursos. */
const MACHINE = 'remotes/focused-name';

/**
 * O nome da máquina em foco, a do servidor que recebe as chamadas da interface (`null`: ninguém diz
 * as máquinas, como no modo web), relido quando a lista ou a conexão de alguma muda; a volta da
 * conexão o store já relê.
 */
const MACHINE_RESOURCE: Resource<string | null> = {
  load: () =>
    window.verbo.remotes
      .overview({})
      .then((read) =>
        read.ok ? (read.value.machines.find((machine) => machine.focused)?.name ?? null) : null,
      ),
  watch: [{ channel: remotesEvents.changed.channel }],
};

/**
 * Os comandos em background do chat (`null`: não deu para ler), relidos só quando o servidor avisa
 * que um comando dele começou, terminou ou foi parado.
 */
function listOf(chat: string): Resource<readonly BackgroundCommand[] | null> {
  return {
    load: () =>
      window.verbo.commands
        .background({ chat })
        .then((read) => (read.ok ? read.value.commands : null)),
    watch: [{ channel: commandsEvents.background.channel, when: (data) => data.chat === chat }],
  };
}

interface Background {
  /**
   * Os comandos em background que os agentes do chat iniciaram, dos mais novos aos mais antigos:
   * `undefined` enquanto não vieram (ou quando não deu para ler).
   */
  readonly commands: readonly BackgroundCommand[] | undefined;
  /** O nome da máquina em que eles rodam (a do servidor do chat); sem ninguém que diga, nenhum. */
  readonly machine: string | undefined;
  /** Para um comando a pedido da pessoa (a lista se relê pelo aviso do servidor). */
  readonly halt: (id: string) => Promise<void>;
}

/**
 * Os comandos em background de um chat, na máquina do servidor dele, relidos quando o servidor avisa
 * que um deles mudou, e parar um deles.
 */
export function useBackground(chat: string): Background {
  const key = `commands/background/${chat}`;
  const commands = useResources([key], () => listOf(chat)).values.get(key) ?? undefined;
  const machine = useResources([MACHINE], () => MACHINE_RESOURCE).values.get(MACHINE) ?? undefined;
  const halt = useCallback(async (id: string): Promise<void> => {
    await window.verbo.commands.halt({ id });
  }, []);
  return { commands, machine, halt };
}
