import type { ReactElement } from 'react';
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
}

/** Uma aba: o ícone e o nome (escolhe a aba) e, se ela se fecha, o botão no canto. */
export function Tab({
  label,
  active,
  onPress,
  onClose,
  closeLabel,
  icon,
  busy = false,
}: TabProps): ReactElement {
  return (
    <div
      className={`flex h-7 max-w-48 min-w-28 shrink-0 items-center gap-1 rounded-md pr-0.5 pl-2 text-xs transition-colors ${active ? 'bg-line text-text' : 'text-muted hover:bg-line hover:text-text'}`}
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
