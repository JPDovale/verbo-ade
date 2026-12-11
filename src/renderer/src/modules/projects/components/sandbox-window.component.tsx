import { useState, type ReactElement, type ReactNode } from 'react';
import { Window, type WindowMoves } from '../../../design-system/patterns/window.pattern';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useSandboxes } from '../hooks/use-sandboxes.hook';
import { useUsage } from '../hooks/use-usage.hook';
import { useWording } from '../hooks/use-wording.hook';
import { NewSandboxComponent } from './new-sandbox.component';
import { SandboxComponent, type SandboxActions } from './sandbox.component';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { StatusComponent } from './status.component';
import { TestsComponent } from './tests.component';

/**
 * Uma janela dos sandboxes: a de um sandbox (o slug é o id), a de criar um no projeto ou a dos
 * testes do projeto (o slug é a raiz).
 */
type SandboxWindow =
  | { readonly kind: 'sandbox'; readonly slug: string }
  | { readonly kind: 'new-sandbox'; readonly slug: string }
  | { readonly kind: 'tests'; readonly slug: string };

export interface SandboxWindowProps {
  /** O que a janela mostra: um sandbox, ou a criação de um no projeto. */
  readonly target: SandboxWindow;
  /** Os botões do canto do cabeçalho (maximizar, fechar). */
  readonly close: ReactNode;
  readonly moves?: WindowMoves | undefined;
  /** Troca o que a janela mostra (o sandbox recém-criado). */
  readonly onShow: (target: SandboxWindow) => void;
  /** Os agentes, para o rosto e o nome de quem pediu cada execução de testes. */
  readonly agents?: readonly Agent[] | undefined;
  /** O rosto do chat que pediu uma execução. */
  readonly faceOf?: ((chat: string) => ReactNode) | undefined;
  /** Abre uma execução de testes (do projeto dado) numa janela dela. */
  readonly onOpenRun?: ((run: string, project: string) => void) | undefined;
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

/** Um sandbox com o consumo dele, relido a cada 5 segundos enquanto a janela está aberta. */
function Measured({
  sandbox,
  actions,
}: {
  readonly sandbox: Sandbox;
  readonly actions: SandboxActions;
}): ReactElement {
  const usage = useUsage(sandbox.project);
  return <SandboxComponent actions={actions} sandbox={sandbox} usage={usage.get(sandbox.id)} />;
}

/**
 * Uma janela dos sandboxes, na seção dos agentes: a de um sandbox (o estado, as portas, a saída), a
 * de criar um no projeto (que, criado, passa a mostrá-lo) ou a dos testes do projeto.
 */
export function SandboxWindowComponent({
  target,
  close,
  moves,
  onShow,
  agents,
  faceOf,
  onOpenRun,
}: SandboxWindowProps): ReactElement {
  const wording = useWording();
  const sandboxes = useSandboxes();
  const [refused, setRefused] = useState<string>();
  if (target.kind === 'tests')
    return (
      <Titled close={close} moves={moves} title={wording.tests}>
        <TestsComponent
          agents={agents}
          faceOf={faceOf}
          onOpen={(run) => onOpenRun?.(run, target.slug)}
          place={target.slug}
          project={target.slug}
        />
      </Titled>
    );
  if (target.kind === 'new-sandbox')
    return (
      <Titled close={close} moves={moves} title={wording.newSandbox}>
        <NewSandboxComponent
          place={target.slug}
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
          {sandbox && <StatusComponent health={sandbox.health} status={sandbox.status} />}
          <Text inline whole>
            {sandbox?.name ?? wording.sandboxes}
          </Text>
          <Spacer />
          {close}
        </>
      }
      moves={moves}
    >
      {sandboxes.state.status === 'failed' && (
        <Text tone="danger">{sandboxes.state.error.message}</Text>
      )}
      {refused !== undefined && <Text tone="danger">{refused}</Text>}
      {sandbox === undefined ? (
        <Text tone="faint">
          {sandboxes.state.status === 'loading' ? wording.creating : wording.sandboxGone}
        </Text>
      ) : (
        <Measured
          actions={{
            start: () => void sandboxes.start(sandbox.id),
            stop: () => void sandboxes.stop(sandbox.id),
            remove: () =>
              void sandboxes.remove(sandbox.id).then((error) => setRefused(error?.message)),
          }}
          sandbox={sandbox}
        />
      )}
    </Window>
  );
}
