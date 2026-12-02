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
  contexts,
  renderFace,
  nameOf,
}: {
  readonly contexts: readonly AgentContext[];
  readonly renderFace?: ((chat: string) => ReactNode) | undefined;
  readonly nameOf?: ((chat: string) => string | undefined) | undefined;
}): ReactElement | null {
  const wording = useWording();
  const { open, toggle } = useDockOpen();
  if (contexts.length === 0) return null;
  return (
    <Aside
      label={wording.dock}
      onToggle={toggle}
      open={open}
      toggleLabel={open ? wording.hideDock : wording.showDock}
    >
      <ContextComponent contexts={contexts} face={renderFace} nameOf={nameOf} />
    </Aside>
  );
}
