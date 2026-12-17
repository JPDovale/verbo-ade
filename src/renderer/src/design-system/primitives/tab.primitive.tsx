import type { DragEvent, ReactElement, ReactNode } from 'react';
import { Icon, type IconName } from './icon.primitive';

export interface TabProps {
  readonly label: string;
  /** A aba à mostra fica destacada. */
  readonly active: boolean;
  readonly onPress: () => void;
  /** Sem ele, a aba não se fecha (a saída de uma aplicação). */
  readonly onClose?: (() => void) | undefined;
  /** O nome do botão de fechar, para quem não vê o ícone. */
  readonly closeLabel?: string | undefined;
  readonly icon: IconName;
  /** Carregando: o ícone gira. */
  readonly busy?: boolean;
  /** O sinal do estado do que a aba mostra (um chat trabalhando, esperando, terminado sem ser visto). */
  readonly mark?: ReactNode;
  /** Segurar a aba e arrastar a leva para outro lugar (outra janela, ou uma janela nova). */
  readonly onDragStart?: (() => void) | undefined;
  readonly onDragEnd?: (() => void) | undefined;
  /** Apagada: o que ela mostra está fora de alcance agora (o contexto de uma máquina sem conexão). */
  readonly dim?: boolean;
  /**
   * Do tamanho do nome, sem a largura mínima das outras (as abas de outra máquina na faixa: são
   * muitas, e só levam a ela).
   */
  readonly fit?: boolean;
}

/** A largura da aba: com um mínimo, para as abas de um lugar terem todas um bom alvo; ou a do nome. */
const WIDTHS = { full: 'max-w-48 min-w-28', fit: 'max-w-48' } as const;

/** Uma aba: o ícone e o nome (escolhe a aba) e, se ela se fecha, o botão no canto. */
export function Tab({
  label,
  active,
  onPress,
  onClose,
  closeLabel,
  icon,
  busy = false,
  mark,
  onDragStart,
  onDragEnd,
  dim = false,
  fit = false,
}: TabProps): ReactElement {
  const movable = onDragStart !== undefined;
  return (
    <div
      draggable={movable}
      onDragEnd={onDragEnd}
      onDragStart={(event: DragEvent) => {
        if (!movable) return;
        event.stopPropagation();
        event.dataTransfer.effectAllowed = 'move';
        onDragStart();
      }}
      className={`flex h-7 ${WIDTHS[fit ? 'fit' : 'full']} shrink-0 items-center gap-1 rounded-md pr-0.5 pl-2 text-xs transition-colors ${active ? 'bg-line text-text' : 'text-muted hover:bg-line hover:text-text'}${dim ? ' opacity-50' : ''}`}
    >
      <button
        aria-current={active ? 'page' : undefined}
        className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
        onClick={onPress}
        title={label}
        type="button"
      >
        <Icon name={busy ? 'loading' : icon} size="tiny" />
        <span className="truncate">{label}</span>
        {mark}
      </button>
      {onClose !== undefined && (
        <button
          aria-label={closeLabel}
          className="flex size-5 shrink-0 items-center justify-center rounded text-faint transition-colors hover:bg-canvas hover:text-text"
          onClick={onClose}
          title={closeLabel}
          type="button"
        >
          <Icon name="close" size="tiny" />
        </button>
      )}
    </div>
  );
}
