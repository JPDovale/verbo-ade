import type { DragEvent, ReactElement, ReactNode } from 'react';

export interface HeaderProps {
  readonly children: ReactNode;
  /** Segurar o cabeçalho e arrastar leva a janela para outro lugar. */
  readonly onDragStart?: (() => void) | undefined;
  readonly onDragEnd?: (() => void) | undefined;
}

/** O cabeçalho de uma janela: o que está aberto e as ações; arrastável quando a janela se move. */
export function Header({ children, onDragStart, onDragEnd }: HeaderProps): ReactElement {
  const movable = onDragStart !== undefined;
  return (
    <header
      className={`flex h-10 shrink-0 items-center gap-2.5 border-b border-line px-3${movable ? ' cursor-grab active:cursor-grabbing' : ''}`}
      draggable={movable}
      onDragEnd={onDragEnd}
      onDragStart={(event: DragEvent) => {
        event.dataTransfer.effectAllowed = 'move';
        onDragStart?.();
      }}
    >
      {children}
    </header>
  );
}
