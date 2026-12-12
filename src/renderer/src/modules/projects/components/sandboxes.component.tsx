import type { ReactElement, ReactNode } from 'react';
import { HoverCard } from '../../../design-system/primitives/hover-card.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { ItemLine } from '../../../design-system/primitives/item-line.primitive';
import { StatusItem } from '../../../design-system/primitives/status-item.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import type { Sandbox, SandboxStatus } from '../../../../../shared/schemas/sandbox.schema';
import { useSandboxes } from '../hooks/use-sandboxes.hook';
import { useTally } from '../hooks/use-tally.hook';
import { useWording } from '../hooks/use-wording.hook';
import { CountComponent } from './count.component';
import { StatusComponent } from './status.component';

export interface SandboxesProps {
  /** A raiz do projeto. */
  readonly project: string;
  /** Abre a janela de um sandbox; sem id, a lista deles (a galeria do projeto). */
  readonly onOpen: (id?: string) => void;
  /** Mostra a janela do navegador do app, depois de abrir uma porta nele. */
  readonly onBrowse?: (() => void) | undefined;
  /** O rosto do chat que subiu o sandbox, quando se sabe. */
  readonly faceOf?: ((chat: string) => ReactNode) | undefined;
}

/** Os estados de quem está a caminho: subindo, esperando a vez ou parando. */
const MOVING: ReadonlySet<SandboxStatus> = new Set(['queued', 'preparing', 'starting', 'stopping']);

/** Uma contagem de dois dígitos: a mais larga que o número guarda (de 0 a 99, a mesma largura). */
const TWO_DIGITS = 99;

/** Depois do número dos que estão no ar: quantos estão a caminho, na largura de dois dígitos. */
function Moving({ moving }: { readonly moving: number }): ReactNode {
  return (
    moving > 0 && (
      <CountComponent
        mark={<Icon name="loading" size="tiny" tone="faint" />}
        value={String(moving)}
        widest={String(TWO_DIGITS)}
      />
    )
  );
}

/**
 * Um sandbox no painel: o estado, o rosto do chat que o subiu e a branch; no ar, as portas, que abrem
 * no navegador do app; no fim, o botão que abre a janela dele.
 */
function Live({
  sandbox,
  visit,
  onOpen,
  faceOf,
}: {
  readonly sandbox: Sandbox;
  readonly visit: (port: number) => void;
} & Pick<SandboxesProps, 'onOpen' | 'faceOf'>): ReactElement {
  const wording = useWording();
  const name = sandbox.branch ?? sandbox.name;
  const ports = sandbox.status === 'running' ? Object.values(sandbox.ports) : [];
  return (
    <ItemLine
      after={
        <IconButton
          icon="unfold"
          label={wording.openSandbox(name)}
          onPress={() => onOpen(sandbox.id)}
          shape="tiny"
        />
      }
      links={ports.map((port) => ({
        value: String(port),
        label: wording.openPort(port),
        onPress: () => visit(port),
      }))}
      mark={
        <>
          <StatusComponent status={sandbox.status} />
          {sandbox.chat !== undefined && faceOf?.(sandbox.chat)}
        </>
      }
      name={name}
    />
  );
}

/**
 * Os sandboxes do projeto escolhido num item da barra de status, sempre à vista: sem nenhum no ar,
 * só o contêiner e o nome (pressionar abre a lista deles); com algum no ar ou a caminho, ao lado, em ícones, quantos estão no ar e quantos sobem, esperam ou param,
 * ao vivo. Passar o mouse mostra, em cima, cada um com as
 * portas (que abrem no navegador do app) e o botão de abri-lo; pressionar abre o sandbox, se é um só,
 * ou a lista deles.
 */
export function SandboxesComponent({
  project,
  onOpen,
  onBrowse,
  faceOf,
}: SandboxesProps): ReactElement {
  const wording = useWording();
  const sandboxes = useSandboxes();
  const { running: up, moving } = useTally(project);
  const live = sandboxes
    .of(project)
    .filter((sandbox) => sandbox.status === 'running' || MOVING.has(sandbox.status));
  const [only] = live;
  if (only === undefined)
    return (
      <StatusItem count={0} icon="sandbox" label={wording.sandboxes} onPress={() => onOpen()} />
    );
  const visit = (port: number): void => {
    sandboxes.visit(port);
    onBrowse?.();
  };
  return (
    <HoverCard
      content={
        <Stack align="stretch" gap="tiny">
          {live.map((sandbox) => (
            <Live
              faceOf={faceOf}
              key={sandbox.id}
              onOpen={onOpen}
              sandbox={sandbox}
              visit={visit}
            />
          ))}
        </Stack>
      }
      layout="item"
      width="wide"
    >
      <StatusItem
        count={up}
        facts={<Moving moving={moving} />}
        icon="sandbox"
        label={wording.sandboxes}
        onPress={() => onOpen(live.length === 1 ? only.id : undefined)}
        spoken={`${wording.sandboxes} ${wording.sandboxesLine(up, moving)}`}
      />
    </HoverCard>
  );
}
