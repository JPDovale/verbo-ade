import type { ReactElement, ReactNode } from 'react';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { HoverCard } from '../../../design-system/primitives/hover-card.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { ItemLine } from '../../../design-system/primitives/item-line.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import type { Sandbox, SandboxStatus } from '../../../../../shared/schemas/sandbox.schema';
import { useSandboxes } from '../hooks/use-sandboxes.hook';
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

/** Embaixo do nome: quantos estão no ar e quantos estão a caminho. */
function Counts({ up, moving }: { readonly up: number; readonly moving: number }): ReactElement {
  const wording = useWording();
  return (
    <>
      {up > 0 && (
        <CountComponent
          mark={<Dot label={wording.status('running')} tone="positive" />}
          value={String(up)}
        />
      )}
      {moving > 0 && (
        <CountComponent
          mark={<Icon name="loading" size="tiny" tone="faint" />}
          value={String(moving)}
        />
      )}
    </>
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
 * Os sandboxes de um projeto num item da barra lateral, do tamanho de um chat, embaixo do nome dele,
 * só enquanto algum está no ar ou a caminho: o contêiner e, embaixo, em ícones, quantos estão no ar e
 * quantos sobem, esperam ou param, ao vivo. Passar o mouse mostra, da largura do item, cada um com as
 * portas (que abrem no navegador do app) e o botão de abri-lo; pressionar abre o sandbox, se é um só,
 * ou a lista deles.
 */
export function SandboxesComponent({
  project,
  onOpen,
  onBrowse,
  faceOf,
}: SandboxesProps): ReactElement | null {
  const wording = useWording();
  const sandboxes = useSandboxes();
  const live = sandboxes
    .of(project)
    .filter((sandbox) => sandbox.status === 'running' || MOVING.has(sandbox.status));
  const [only] = live;
  if (only === undefined) return null;
  const up = live.filter((sandbox) => sandbox.status === 'running').length;
  const moving = live.length - up;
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
      layout="stretch"
      width="anchor"
    >
      <NavItem
        active={false}
        facts={<Counts moving={moving} up={up} />}
        height="roomy"
        label={wording.sandboxes}
        leading={<Icon name="sandbox" size="medium" tone="faint" />}
        onPress={() => onOpen(live.length === 1 ? only.id : undefined)}
        spoken={`${wording.sandboxes} ${wording.sandboxesLine(up, moving)}`}
      />
    </HoverCard>
  );
}
