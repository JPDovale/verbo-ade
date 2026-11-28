import type { ReactElement, ReactNode } from 'react';
import { Window, type WindowMoves } from '../../../design-system/patterns/window.pattern';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useSandboxes } from '../hooks/use-sandboxes.hook';
import { useWording } from '../hooks/use-wording.hook';
import { NewSandboxComponent } from './new-sandbox.component';
import type { SandboxWindow } from './place.component';
import { SandboxComponent } from './sandbox.component';
import { StatusComponent } from './status.component';
import { TestsComponent } from './tests.component';

export interface SandboxWindowProps {
  /** O que a janela mostra: um sandbox, ou a criação de um no projeto. */
  readonly target: SandboxWindow;
  /** Onde se trabalha agora (um projeto ou a cópia de um sandbox). */
  readonly place: string | undefined;
  /** Os botões do canto do cabeçalho (maximizar, fechar). */
  readonly close: ReactNode;
  readonly moves?: WindowMoves | undefined;
  /** Troca o que a janela mostra (o sandbox recém-criado). */
  readonly onShow: (target: SandboxWindow) => void;
  /** Troca onde se trabalha; sem quem troque, o botão de trabalhar no sandbox não aparece. */
  readonly onSelect?: ((project: string | undefined) => void) | undefined;
}

/** Uma janela com um título só no cabeçalho (e os botões do canto). */
function Titled({
  title,
  close,
  moves,
  children,
}: {
  readonly title: string;
  readonly close: ReactNode;
  readonly moves?: WindowMoves | undefined;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <Window
      header={
        <>
          <Text inline>{title}</Text>
          <Spacer />
          {close}
        </>
      }
      moves={moves}
    >
      {children}
    </Window>
  );
}

/**
 * Uma janela dos sandboxes, na seção dos agentes: a de um sandbox (o estado, as portas, a saída), a
 * de criar um no projeto (que, criado, passa a mostrá-lo) ou a dos testes do projeto. Apagar o sandbox em que se trabalha
 * volta ao projeto dele.
 */
export function SandboxWindowComponent({
  target,
  place,
  close,
  moves,
  onShow,
  onSelect,
}: SandboxWindowProps): ReactElement {
  const wording = useWording();
  const sandboxes = useSandboxes();
  if (target.kind === 'tests')
    return (
      <Titled close={close} moves={moves} title={wording.tests}>
        <TestsComponent place={place ?? target.slug} project={target.slug} />
      </Titled>
    );
  if (target.kind === 'new-sandbox')
    return (
      <Titled close={close} moves={moves} title={wording.newSandbox}>
        <NewSandboxComponent
          place={place}
          onCreate={async (folder) => {
            const created = await sandboxes.create(folder);
            if (created.sandbox) onShow({ kind: 'sandbox', slug: created.sandbox.id });
            return created.error?.message;
          }}
          project={target.slug}
        />
      </Titled>
    );
  const sandbox = sandboxes.find(target.slug);
  return (
    <Window
      header={
        <>
          {sandbox && <StatusComponent status={sandbox.status} />}
          <Text inline>{sandbox?.name ?? wording.sandboxes}</Text>
          <Spacer />
          {close}
        </>
      }
      moves={moves}
    >
      {sandboxes.state.status === 'failed' && (
        <Text tone="danger">{sandboxes.state.error.message}</Text>
      )}
      {sandbox === undefined ? (
        <Text tone="faint">
          {sandboxes.state.status === 'loading' ? wording.creating : wording.sandboxGone}
        </Text>
      ) : (
        <SandboxComponent
          actions={{
            start: () => void sandboxes.start(sandbox.id),
            stop: () => void sandboxes.stop(sandbox.id),
            remove: () => {
              if (place === sandbox.path) onSelect?.(sandbox.project);
              void sandboxes.remove(sandbox.id);
            },
            use: () => onSelect?.(sandbox.path),
          }}
          using={place === sandbox.path}
          sandbox={sandbox}
        />
      )}
    </Window>
  );
}
