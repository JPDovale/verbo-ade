import { useEffect, useRef, type ReactElement } from 'react';
import { Icon, type IconName } from './icon.primitive';

const TONES = {
  default: 'text-text',
  danger: 'text-danger',
} as const;

interface MenuItem {
  readonly id: string;
  readonly label: string;
  readonly icon: IconName;
  readonly tone?: keyof typeof TONES;
  /** Fora de alcance agora: aparece apagada, com o porquê no lugar da dica. */
  readonly disabled?: boolean;
  /** Por que não dá agora (aparece ao parar o mouse em cima). */
  readonly hint?: string | undefined;
  readonly onChoose: () => void;
}

export interface MenuProps {
  /** De que o menu é: o nome e, embaixo e discreto, o que mais se sabe dele (a pasta). */
  readonly title: string;
  readonly hint?: string | undefined;
  readonly items: readonly MenuItem[];
  /** Sem cabeçalho, o título só nomeia o menu (as opções de criar). */
  readonly heading?: boolean;
  /** Pede para sumir: uma ação escolhida, um clique fora ou Esc. */
  readonly onDismiss: () => void;
}

/**
 * Um menu, embaixo de quem o abriu (o pai precisa ser `relative`): do que se trata e as ações, uma
 * por linha. Abre com a primeira em foco. Um clique dentro do pai não o dispensa: quem o abriu
 * decide o que fazer com ele.
 */
export function Menu({ title, hint, items, heading = true, onDismiss }: MenuProps): ReactElement {
  const root = useRef<HTMLDivElement>(null);
  const dismiss = useRef(onDismiss);
  useEffect(() => {
    dismiss.current = onDismiss;
  });
  useEffect(() => {
    root.current?.querySelector('button')?.focus();
    const away = (event: PointerEvent): void => {
      const opener = root.current?.parentElement;
      const inside = event.target instanceof Node && opener?.contains(event.target);
      if (!inside) dismiss.current();
    };
    const escape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') dismiss.current();
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  return (
    <div
      aria-label={title}
      className="absolute inset-x-0 top-full z-20 mt-1 flex flex-col gap-0.5 rounded-xl border border-line bg-canvas p-1"
      ref={root}
      role="menu"
    >
      {heading && (
        <div className="flex flex-col gap-0.5 border-b border-line px-2 pt-1 pb-2">
          <span className="truncate text-xs font-medium text-text">{title}</span>
          {hint && <span className="truncate text-tiny text-faint">{hint}</span>}
        </div>
      )}
      {items.map((item) => (
        <button
          className={`flex h-8 shrink-0 items-center gap-2 rounded-lg px-2 text-left text-sm transition-colors hover:bg-line disabled:pointer-events-none disabled:opacity-40 ${TONES[item.tone ?? 'default']}`}
          disabled={item.disabled === true}
          key={item.id}
          onClick={() => {
            onDismiss();
            item.onChoose();
          }}
          role="menuitem"
          title={item.hint}
          type="button"
        >
          <Icon name={item.icon} size="small" />
          <span className="truncate">{item.label}</span>
        </button>
      ))}
    </div>
  );
}
