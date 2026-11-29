import { useState, type ReactElement, type ReactNode } from 'react';
import { Icon, type IconName } from './icon.primitive';
import { IconButton } from './icon-button.primitive';
import { Menu, type MenuProps } from './menu.primitive';

export interface NavGroupProps {
  readonly title: string;
  /** Miúdo, ao lado do nome, depois de um traço (a pasta pessoal, quem é a pessoa no projeto). */
  readonly detail?: string | undefined;
  /** As ações do grupo, no clique direito sobre o nome; sem elas, o clique direito não faz nada. */
  readonly menu?: Pick<MenuProps, 'hint' | 'items'> | undefined;
  /** Os botões dentro do cabeçalho (a galeria, os testes): o desenho, o nome e o que abrem. */
  readonly buttons?:
    | readonly {
        readonly icon: IconName;
        readonly label: string;
        readonly onPress: () => void;
      }[]
    | undefined;
  /** O "+", dentro do cabeçalho: o nome dele e o que ele faz. */
  readonly add?: { readonly label: string; readonly onPress: () => void } | undefined;
  /** O que há no grupo. */
  readonly children: ReactNode;
}

/** Os botões e o "+", dentro da linha do cabeçalho. */
function Actions({
  buttons = [],
  add,
}: {
  readonly buttons: NavGroupProps['buttons'];
  readonly add: NavGroupProps['add'];
}): ReactElement {
  return (
    <>
      {buttons.map((button) => (
        <IconButton {...button} key={button.label} shape="tiny" tone="raised" />
      ))}
      {add && (
        <IconButton icon="add" label={add.label} onPress={add.onPress} shape="tiny" tone="raised" />
      )}
    </>
  );
}

/**
 * Um grupo da barra lateral (a pasta pessoal ou um projeto), com o que é dele embaixo do nome. O
 * cabeçalho é uma linha discreta: o nome, o detalhe ao lado, a seta e, dentro dela, os botões e o
 * "+". Começa aberto; pressionar a linha recolhe ou mostra (os botões dela, não), o clique direito
 * (ou a tecla de menu) abre as ações e o "+" faz a dele na hora.
 */
export function NavGroup({
  title,
  detail,
  menu,
  buttons,
  add,
  children,
}: NavGroupProps): ReactElement {
  const [open, setOpen] = useState(true);
  const [asked, setAsked] = useState(false);
  const dismiss = (): void => setAsked(false);
  return (
    <section className="flex flex-col gap-2 px-2 py-1.5">
      <div className="relative">
        <div
          className="flex h-8 items-center gap-0.5 rounded-md pr-1 transition-colors hover:bg-line"
          onContextMenu={(event) => {
            event.preventDefault();
            setAsked(menu !== undefined);
          }}
        >
          <button
            aria-expanded={open}
            aria-haspopup={menu ? 'menu' : undefined}
            className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-md px-2.5 text-left"
            onClick={() => {
              dismiss();
              setOpen(!open);
            }}
            type="button"
          >
            <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
              <span className="truncate text-xs font-semibold text-muted">{title}</span>
              {detail && <span className="truncate text-tiny text-faint">– {detail}</span>}
            </span>
            <span
              className={`flex shrink-0 text-faint transition-transform ${open ? 'rotate-90' : ''}`}
            >
              <Icon name="more" size="tiny" />
            </span>
          </button>
          <Actions
            add={add && { ...add, onPress: () => (dismiss(), add.onPress()) }}
            buttons={buttons}
          />
        </div>
        {asked && menu && <Menu {...menu} onDismiss={dismiss} title={title} />}
      </div>
      {open && children}
    </section>
  );
}
