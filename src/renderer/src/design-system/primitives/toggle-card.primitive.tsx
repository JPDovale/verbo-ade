import type { ReactElement, ReactNode } from 'react';

export interface ToggleCardProps {
  /** O nome do que se liga (um servidor MCP). */
  readonly label: string;
  /** O desenho à esquerda do nome (o logotipo do servidor). */
  readonly leading: ReactNode;
  readonly on: boolean;
  readonly onToggle: () => void;
  /** O que aparece embaixo, ligado (quantas ferramentas ele usa). */
  readonly children?: ReactNode;
}

/**
 * Um cartão que se liga e desliga inteiro (um servidor MCP de um agente): o desenho, o nome e o
 * interruptor numa linha; ligado, o cartão acende e mostra embaixo o que vem com ele.
 */
export function ToggleCard({
  label,
  leading,
  on,
  onToggle,
  children,
}: ToggleCardProps): ReactElement {
  return (
    <div
      className={`flex flex-col gap-2 rounded-xl border p-2 transition-colors ${on ? 'border-line-strong bg-surface' : 'border-line hover:bg-surface'}`}
    >
      <button
        aria-checked={on}
        className="flex items-center gap-3 text-left"
        onClick={onToggle}
        role="switch"
        type="button"
      >
        {leading}
        <span className={`min-w-0 flex-1 truncate ${on ? 'text-text' : 'text-muted'}`}>
          {label}
        </span>
        <span
          aria-hidden="true"
          className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${on ? 'justify-end bg-accent' : 'justify-start bg-line-strong'}`}
        >
          <span className={`size-4 rounded-full ${on ? 'bg-on-accent' : 'bg-muted'}`} />
        </span>
      </button>
      {children}
    </div>
  );
}
