import type { ReactElement, ReactNode } from 'react';
import { Aside } from '../../../design-system/primitives/aside.primitive';
import { useDockOpen } from '../hooks/use-dock-open.hook';
import { useWording } from '../hooks/use-wording.hook';
import { ContextComponent, type AgentContext } from './context.component';

/**
 * A seção lateral de um chat fora de projeto: sem sandboxes nem testes, só a janela de contexto de
 * cada agente (recolhida ou aberta como a do ambiente).
 */
export function ContextDockComponent({
  chat,
  contexts,
  renderFace,
  nameOf,
}: {
  /** O chat aberto: a seção é dele (recolhida ou aberta só nele). */
  readonly chat: string;
  readonly contexts: readonly AgentContext[];
  readonly renderFace?: ((chat: string) => ReactNode) | undefined;
  readonly nameOf?: ((chat: string) => string | undefined) | undefined;
}): ReactElement | null {
  const wording = useWording();
  const { open, toggle } = useDockOpen(chat);
  if (contexts.length === 0) return null;
  return (
    <Aside
      label={wording.dock}
      onToggle={toggle}
      open={open}
      hideLabel={wording.hideDock}
      showLabel={wording.showDock}
    >
      <ContextComponent contexts={contexts} face={renderFace} nameOf={nameOf} />
    </Aside>
  );
}
