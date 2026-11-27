import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Icon } from './icon.primitive';

interface DropdownItem {
  readonly id: string;
  /** O que a opção mostra (uma amostra, um nome). */
  readonly content: ReactNode;
}

interface DropdownGroup {
  readonly id: string;
  /** O nome do grupo, para quem não vê o ícone (e na dica ao passar o mouse). */
  readonly label: string;
  /** O ícone do grupo na barra da esquerda (a marca de um provedor). */
  readonly content: ReactNode;
  readonly items: readonly DropdownItem[];
}

export interface DropdownProps {
  /** O nome da escolha, para quem não a vê. */
  readonly label: string;
  /** O que o botão mostra: a opção escolhida. */
  readonly value: ReactNode;
  /** As opções, numa lista só. */
  readonly items?: readonly DropdownItem[];
  /** Ou as opções em grupos: os grupos numa barra à esquerda, as opções do grupo aberto à direita. */
  readonly groups?: readonly DropdownGroup[];
  /** O id da opção escolhida, marcada na lista. */
  readonly selected: string;
  readonly onChoose: (id: string) => void;
}

interface OptionsProps {
  readonly items: readonly DropdownItem[];
  readonly selected: string;
  readonly onChoose: (id: string) => void;
  readonly onKeyDown: (event: KeyboardEvent) => void;
}

/** As opções, uma por linha, a escolhida marcada. */
function Options({ items, selected, onChoose, onKeyDown }: OptionsProps): ReactElement[] {
  return items.map((item) => (
    <button
      aria-pressed={item.id === selected}
      className={`flex h-9 shrink-0 items-center gap-2 rounded-lg px-1.5 text-left transition-colors ${item.id === selected ? 'bg-line' : 'hover:bg-line'}`}
      key={item.id}
      onClick={() => onChoose(item.id)}
      onKeyDown={onKeyDown}
      type="button"
    >
      <span className="min-w-0 flex-1 truncate">{item.content}</span>
      {item.id === selected && <Icon name="ok" size="small" tone="accent" />}
    </button>
  ));
}

interface GroupedProps extends Omit<OptionsProps, 'items'> {
  readonly groups: readonly DropdownGroup[];
}

/** Os grupos numa barra estreita à esquerda, só o ícone (o aberto destacado), e as opções do grupo aberto à direita. */
function Grouped({ groups, selected, onChoose, onKeyDown }: GroupedProps): ReactElement {
  const [open, setOpen] = useState(
    () =>
      (groups.find((group) => group.items.some((item) => item.id === selected)) ?? groups[0])?.id,
  );
  const items = groups.find((group) => group.id === open)?.items ?? [];
  return (
    <div className="absolute top-full right-0 z-10 mt-1.5 flex w-72 overflow-hidden rounded-xl border border-line bg-canvas">
      <div className="flex shrink-0 flex-col gap-0.5 border-r border-line p-1">
        {groups.map((group) => (
          <button
            aria-current={group.id === open ? 'true' : undefined}
            aria-label={group.label}
            className={`flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors ${group.id === open ? 'bg-line' : 'hover:bg-line'}`}
            key={group.id}
            onClick={() => setOpen(group.id)}
            onKeyDown={onKeyDown}
            title={group.label}
            type="button"
          >
            {group.content}
          </button>
        ))}
      </div>
      <div className="scrollbar-none flex max-h-80 min-w-0 flex-1 flex-col gap-0.5 overflow-y-auto p-1">
        <Options items={items} onChoose={onChoose} onKeyDown={onKeyDown} selected={selected} />
      </div>
    </div>
  );
}

/**
 * Uma escolha entre várias opções: o botão mostra a escolhida e abre, embaixo, a lista de todas, uma
 * por linha, a escolhida marcada; com grupos, a lista ganha uma barra dos grupos à esquerda, e
 * escolher um grupo troca as opções. Escolher uma opção, clicar fora ou apertar Esc fecha.
 */
export function Dropdown({
  label,
  value,
  items = [],
  groups,
  selected,
  onChoose,
}: DropdownProps): ReactElement {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent): void => {
      if (!(event.target instanceof Node) || !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);
  const closeOnEscape = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') setOpen(false);
  };
  const choose = (id: string): void => {
    onChoose(id);
    setOpen(false);
  };
  const options = { selected, onChoose: choose, onKeyDown: closeOnEscape };
  return (
    <div className="no-drag relative min-w-0" ref={root}>
      <button
        aria-expanded={open}
        aria-label={label}
        className="flex h-8 w-56 max-w-full items-center gap-2 rounded-lg bg-line px-2 text-left transition-colors hover:bg-line-strong"
        onClick={() => setOpen(!open)}
        onKeyDown={closeOnEscape}
        type="button"
      >
        <span className="min-w-0 flex-1 truncate">{value}</span>
        <Icon name="expand" size="small" tone="faint" />
      </button>
      {open && groups && <Grouped groups={groups} {...options} />}
      {open && !groups && (
        <div className="scrollbar-none absolute top-full right-0 z-10 mt-1.5 flex max-h-80 w-64 flex-col gap-0.5 overflow-x-hidden overflow-y-auto rounded-xl border border-line bg-canvas p-1">
          <Options items={items} {...options} />
        </div>
      )}
    </div>
  );
}
