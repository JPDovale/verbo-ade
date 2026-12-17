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
  /**
   * O sinal do estado do que a aba mostra (um chat trabalhando, esperando, terminado sem ser visto),
   * num lugar do mesmo tamanho em toda aba, vazio sem sinal: o sinal que chega ou sai não muda a
   * largura dela.
   */
  readonly mark?: ReactNode;
  /** Segurar a aba e arrastar a leva para outro lugar (outra janela, ou uma janela nova). */
  readonly onDragStart?: (() => void) | undefined;
  readonly onDragEnd?: (() => void) | undefined;
  /** Apagada: o que ela mostra está fora de alcance agora (o contexto de uma máquina sem conexão). */
  readonly dim?: boolean;
}

/**
 * Uma aba: o ícone, o nome e o lugar do sinal (escolhe a aba) e, se ela se fecha, o botão no canto.
 * Toda aba tem a mesma largura para o mesmo nome (com um mínimo, para ser um bom alvo, e um máximo,
 * que corta o nome comprido): destacada ou não, com sinal ou sem, de uma máquina ou de outra.
 */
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
      className={`flex h-7 max-w-48 min-w-28 shrink-0 items-center gap-1 rounded-md pr-0.5 pl-2 text-xs transition-colors ${active ? 'bg-line text-text' : 'text-muted hover:bg-line hover:text-text'}${dim ? ' opacity-50' : ''}`}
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
        <span className="flex size-5 shrink-0 items-center justify-center gap-0.5">{mark}</span>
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
