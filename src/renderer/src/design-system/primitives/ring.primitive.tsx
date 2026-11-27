import type { ReactElement } from 'react';

export interface RingProps {
  /** O quanto está cheio, de 0 a 1; sem valor, só o aro. */
  readonly value: number | undefined;
  /** O que o anel mede, com os números, para quem não o vê (e na dica ao passar o mouse). */
  readonly label: string;
}

/**
 * Um anel pequeno que enche como um relógio (a janela de contexto de um chat): o aro apagado e, por
 * cima, o arco do que já foi usado, que fica na cor de perigo quando passa de 85%.
 */
export function Ring({ value, label }: RingProps): ReactElement {
  const filled = Math.round(Math.min(1, Math.max(0, value ?? 0)) * 100);
  return (
    <span
      className="no-drag flex size-7 shrink-0 items-center justify-center rounded-md hover:bg-line"
      title={label}
    >
      <svg aria-label={label} className="size-4 -rotate-90" role="img" viewBox="0 0 16 16">
        <circle className="fill-none stroke-line-strong" cx="8" cy="8" r="6" strokeWidth="2" />
        <circle
          className={`fill-none ${filled > 85 ? 'stroke-danger' : 'stroke-accent'}`}
          cx="8"
          cy="8"
          pathLength="100"
          r="6"
          strokeDasharray={`${filled} 100`}
          strokeLinecap="round"
          strokeWidth="2"
        />
      </svg>
    </span>
  );
}
