import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Icon, type IconName } from './icon.primitive';

/** O botão e onde a lista abre, em cada jeito do seletor. */
const VARIANTS = {
  /** Uma linha de configuração: o botão largo, a lista embaixo, alinhada à direita. */
  field: {
    button: 'h-8 w-56 max-w-full gap-2 rounded-lg bg-line px-2 hover:bg-line-strong',
    popup: 'top-full right-0 mt-1.5',
  },
  /** Sozinho numa coluna (o modelo de um agente): o botão na largura toda, a lista embaixo, à esquerda. */
  wide: {
    button: 'h-10 w-full gap-2.5 rounded-lg border border-line px-3 hover:bg-line',
    popup: 'top-full left-0 mt-1.5',
  },
  /** No cabeçalho de uma janela: o botão do tamanho do texto, a lista embaixo, à esquerda. */
  header: {
    button: 'h-7 max-w-48 gap-1 rounded-md px-1.5 hover:bg-line',
    popup: 'top-full left-0 mt-1.5',
  },
  /** No canto direito do cabeçalho de uma janela: o botão do tamanho do texto, a lista embaixo, alinhada à direita. */
  end: {
    button: 'h-7 max-w-48 gap-1 rounded-md px-1.5 hover:bg-line',
    popup: 'top-full right-0 mt-1.5',
  },
  /** Dentro de uma caixa (a mensagem de um chat): o botão do tamanho do texto, a lista em cima, alinhada à esquerda. */
  chip: {
    button: 'h-7 max-w-48 gap-1 rounded-md px-1.5 hover:bg-line',
    popup: 'bottom-full left-0 mb-1.5',
  },
} as const;

type Variant = keyof typeof VARIANTS;

interface DropdownItem {
  readonly id: string;
  /** O que a opção mostra (uma amostra, um nome). */
  readonly content: ReactNode;
}

/** Uma ação no topo da lista, antes das opções (abrir outro projeto). */
interface DropdownAction {
  readonly id: string;
  readonly icon: IconName;
  readonly label: string;
  readonly tone?: 'default' | 'danger';
  readonly onChoose: () => void;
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
  readonly variant?: Variant;
  /** Um título pequeno no topo da lista, dizendo do que se trata a escolha (e uma frase, se houver). */
  readonly heading?: { readonly title: string; readonly hint?: string } | undefined;
  /** As ações no topo da lista, antes das opções e com um fio embaixo (só na lista sem grupos). */
  readonly actions?: readonly DropdownAction[] | undefined;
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

/** O topo da lista: do que se trata a escolha, e uma frase discreta embaixo. */
function Heading({
  title,
  hint,
}: {
  readonly title: string;
  readonly hint?: string;
}): ReactElement {
  return (
    <div className="flex flex-col gap-0.5 border-b border-line px-1.5 pt-1 pb-2">
      <span className="text-xs font-medium text-text">{title}</span>
      {hint && <span className="text-xs text-faint">{hint}</span>}
    </div>
  );
}

/** As ações no topo da lista, uma por linha, com um fio embaixo: cada uma fecha a lista e faz a dela. */
function Actions({
  actions,
  onChoose,
  onKeyDown,
}: {
  readonly actions: readonly DropdownAction[];
  readonly onChoose: (action: DropdownAction) => void;
  readonly onKeyDown: (event: KeyboardEvent) => void;
}): ReactElement {
  return (
    <div className="mb-0.5 flex flex-col gap-0.5 border-b border-line pb-1">
      {actions.map((action) => (
        <button
          className={`flex h-9 shrink-0 items-center gap-2 rounded-lg px-1.5 text-left transition-colors hover:bg-line ${action.tone === 'danger' ? 'text-danger' : 'text-text'}`}
          key={action.id}
          onClick={() => onChoose(action)}
          onKeyDown={onKeyDown}
          type="button"
        >
          <Icon name={action.icon} size="small" />
          <span className="min-w-0 flex-1 truncate">{action.label}</span>
        </button>
      ))}
    </div>
  );
}

interface GroupedProps extends Omit<OptionsProps, 'items'> {
  readonly groups: readonly DropdownGroup[];
  readonly variant: Variant;
}

/** Os grupos numa barra estreita à esquerda, só o ícone (o aberto destacado), e à direita o nome do grupo aberto e as opções dele. */
function Grouped({ groups, selected, onChoose, onKeyDown, variant }: GroupedProps): ReactElement {
  const [open, setOpen] = useState(
    () =>
      (groups.find((group) => group.items.some((item) => item.id === selected)) ?? groups[0])?.id,
  );
  const current = groups.find((group) => group.id === open);
  const items = current?.items ?? [];
  return (
    <div
      className={`absolute z-10 flex w-72 overflow-hidden rounded-xl border border-line bg-canvas ${VARIANTS[variant].popup}`}
    >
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
        {current && (
          <span className="truncate px-1.5 pt-1 pb-0.5 text-xs text-faint">{current.label}</span>
        )}
        <Options items={items} onChoose={onChoose} onKeyDown={onKeyDown} selected={selected} />
      </div>
    </div>
  );
}

/**
 * Uma escolha entre várias opções: o botão mostra a escolhida e abre, embaixo, a lista de todas, uma
 * por linha, a escolhida marcada; com grupos, a lista ganha uma barra dos grupos à esquerda, e
 * escolher um grupo troca as opções. Em cima das opções, com um fio embaixo, podem vir ações (abrir
 * outro projeto). Escolher uma opção ou uma ação, clicar fora ou apertar Esc fecha.
 */
export function Dropdown({
  label,
  value,
  items = [],
  groups,
  selected,
  onChoose,
  variant = 'field',
  heading,
  actions = [],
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
        className={`flex items-center text-left transition-colors ${VARIANTS[variant].button}`}
        onClick={() => setOpen(!open)}
        onKeyDown={closeOnEscape}
        type="button"
      >
        <span className="min-w-0 flex-1 truncate">{value}</span>
        <Icon name="expand" size="small" tone="faint" />
      </button>
      {open && groups && <Grouped groups={groups} variant={variant} {...options} />}
      {open && !groups && (
        <div
          className={`scrollbar-none absolute z-10 flex max-h-80 w-64 flex-col gap-0.5 overflow-x-hidden overflow-y-auto rounded-xl border border-line bg-canvas p-1 ${VARIANTS[variant].popup}`}
        >
          {heading && <Heading {...heading} />}
          {actions.length > 0 && (
            <Actions
              actions={actions}
              onChoose={(action) => {
                setOpen(false);
                action.onChoose();
              }}
              onKeyDown={closeOnEscape}
            />
          )}
          <Options items={items} {...options} />
        </div>
      )}
    </div>
  );
}
