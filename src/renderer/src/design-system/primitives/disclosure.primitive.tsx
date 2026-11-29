import type { ReactElement, ReactNode } from 'react';
import { Icon } from './icon.primitive';

export interface DisclosureProps {
  /** A linha que aparece fechada (o resumo); pressioná-la abre ou fecha. */
  readonly summary: ReactNode;
  /** O nome da linha, para quem não a vê. */
  readonly label: string;
  readonly open: boolean;
  readonly onToggle: () => void;
  /** Um botão dentro da linha, no fim dela, que não a abre (subir ou parar um sandbox). */
  readonly action?: ReactNode;
  /** O que aparece embaixo da linha quando aberta. */
  readonly children: ReactNode;
}

/**
 * Uma linha que se abre: fechada, só o resumo numa linha, com a seta à esquerda; aberta, a seta
 * vira para baixo e o conteúdo aparece embaixo, recuado (um comando que o assistente rodou).
 */
export function Disclosure({
  summary,
  label,
  open,
  onToggle,
  action,
  children,
}: DisclosureProps): ReactElement {
  // Com uma ação, quem acende é a linha inteira (o botão dela junto), como na barra lateral.
  const shape = action === undefined ? 'h-7 transition-colors hover:bg-line' : 'h-full flex-1';
  const line = (
    <button
      aria-expanded={open}
      aria-label={label}
      className={`flex min-w-0 items-center gap-1.5 rounded-md px-1 text-left ${shape}`}
      onClick={onToggle}
      title={label}
      type="button"
    >
      <span className={`flex shrink-0 text-faint transition-transform ${open ? 'rotate-90' : ''}`}>
        <Icon name="more" size="tiny" />
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-2">{summary}</span>
    </button>
  );
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {action === undefined ? (
        line
      ) : (
        <div className="flex h-7 min-w-0 items-center gap-0.5 rounded-md pr-0.5 transition-colors hover:bg-line">
          {line}
          {action}
        </div>
      )}
      {open && <div className="flex min-w-0 flex-col gap-1.5 pl-6">{children}</div>}
    </div>
  );
}
