import { Children, type ReactElement, type ReactNode } from 'react';

export interface ItemCardProps {
  /** O desenho à esquerda (o ícone, o rosto do agente). */
  readonly leading: ReactNode;
  readonly title: ReactNode;
  /** A linha de baixo, discreta (o arquivo, o horário). */
  readonly detail?: ReactNode;
  /** O que fica à direita, fora do que abre (o interruptor, os botões). */
  readonly trailing?: ReactNode;
  /** Pressionar o desenho e o nome abre (ou fecha) o que vem embaixo; o nome diz o quê. */
  readonly onToggle?: (() => void) | undefined;
  readonly label?: string | undefined;
  readonly open?: boolean;
  /** O que aparece embaixo, separado por um fio (o script, o formulário, a última execução). */
  readonly children?: ReactNode;
}

const HEAD = 'flex min-w-0 flex-1 items-center gap-3 text-left';

/**
 * Um item de uma lista em cartão (um eval, um gatilho): o desenho, o nome com a linha de baixo e, à
 * direita, as ações. Com `onToggle`, o desenho e o nome abrem o que vem embaixo, e o cartão acende
 * enquanto aberto. Sem nada a mostrar embaixo (filhos vazios), não há fio nem espaço.
 */
export function ItemCard({
  leading,
  title,
  detail,
  trailing,
  onToggle,
  label,
  open = false,
  children,
}: ItemCardProps): ReactElement {
  const head = (
    <>
      {leading}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm text-text">{title}</span>
        {detail && <span className="truncate text-xs text-faint">{detail}</span>}
      </span>
    </>
  );
  return (
    <div
      className={`flex min-w-0 flex-col rounded-xl border transition-colors ${open ? 'border-line-strong bg-surface' : 'border-line'}`}
    >
      <div className="flex min-w-0 items-center gap-2 p-2">
        {onToggle ? (
          <button
            aria-expanded={open}
            aria-label={label}
            className={HEAD}
            onClick={onToggle}
            type="button"
          >
            {head}
          </button>
        ) : (
          <div className={HEAD}>{head}</div>
        )}
        {trailing}
      </div>
      {Children.toArray(children).length > 0 && (
        <div className="flex flex-col gap-2 border-t border-line p-3">{children}</div>
      )}
    </div>
  );
}
