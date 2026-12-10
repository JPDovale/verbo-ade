import { useState, type ReactElement, type ReactNode } from 'react';
import { Icon, type IconName } from './icon.primitive';
import { Menu, type MenuProps } from './menu.primitive';

const HEIGHTS = {
  /** Os botões discretos do topo da barra lateral (nova conversa, pesquisar, novo projeto). */
  slim: 'h-8',
  /** As páginas de uma seção (as configurações). */
  compact: 'h-9',
  /** As conversas da barra lateral: o rosto pequeno, o título e a linha de baixo, baixas. */
  cozy: 'h-11',
  /** Os agentes e as salas: o mascote ou a marca em destaque, o nome e o codinome. */
  roomy: 'h-14',
} as const;

export interface NavItemProps {
  readonly icon?: IconName;
  /** Um desenho no lugar do ícone (o mascote de um agente, a marca de uma sala). */
  readonly leading?: ReactNode;
  /** Ação irmã, com seu próprio foco e clique. */
  readonly accessory?: ReactNode;
  /** Uma linha discreta embaixo do nome (o codinome de um agente). */
  readonly detail?: string | undefined;
  /** Ícones com números embaixo do nome, no lugar da linha discreta (o que anda numa fila de testes). */
  readonly facts?: ReactNode;
  /** O que o item diz a quem não o vê, no lugar do texto dele (quando embaixo do nome vão ícones). */
  readonly spoken?: string | undefined;
  readonly height?: keyof typeof HEIGHTS;
  readonly label: string;
  /** O nome em destaque (peso 500, na cor do texto): algo ali pede a atenção da pessoa. */
  readonly emphasis?: boolean;
  /** O nome cortado aparece inteiro ao passar o mouse (uma branch comprida). */
  readonly whole?: boolean;
  readonly active: boolean;
  readonly onPress: () => void;
  /** As ações do item, no clique direito, embaixo dele; sem elas, o clique direito não faz nada. */
  readonly menu?: Pick<MenuProps, 'title' | 'hint' | 'items'> | undefined;
}

function leadingOf(
  height: keyof typeof HEIGHTS,
  leading: ReactNode,
  icon: IconName | undefined,
): ReactNode {
  if (leading !== undefined && height === 'roomy')
    return <span className="flex size-10 shrink-0 items-center justify-center">{leading}</span>;
  if (leading !== undefined && height === 'cozy')
    return <span className="flex size-8 shrink-0 items-center justify-center">{leading}</span>;
  return leading ?? (icon && <Icon name={icon} size="small" />);
}

/** O nome (inteiro ao passar o mouse, se pedido) e, embaixo, a linha discreta ou os ícones com números. */
function Name({
  label,
  emphasis,
  whole,
  detail,
  facts,
}: Pick<NavItemProps, 'label' | 'detail' | 'facts'> & {
  readonly emphasis: boolean;
  readonly whole: boolean;
}): ReactElement {
  return (
    <span className="flex min-w-0 flex-col">
      <span
        className={emphasis ? 'truncate font-medium text-text' : 'truncate'}
        title={whole ? label : undefined}
      >
        {label}
      </span>
      {detail && <span className="truncate text-xs text-faint">{detail}</span>}
      {facts !== undefined && (
        <span className="flex min-w-0 items-center gap-2.5 text-xs text-faint">{facts}</span>
      )}
    </span>
  );
}

/** Com uma ação, quem acende é a linha inteira (a ação junto), para ela não ficar fora do realce. */
function withAccessory(item: ReactElement, accessory: ReactNode, shade: string): ReactElement {
  if (accessory === undefined) return item;
  return (
    <div
      className={`flex shrink-0 items-center gap-1.5 rounded-lg pr-2.5 transition-colors ${shade}`}
    >
      {item}
      {accessory}
    </div>
  );
}

/**
 * Um item de uma Sidebar: o ícone (ou um desenho) e, ao lado, o nome com, embaixo, uma linha discreta
 * se houver; o aberto fica destacado. Com um menu, o clique direito (ou a tecla de menu) abre as
 * ações embaixo do item. Num item alto, o desenho fica no centro de um quadrado fixo:
 * mascotes, salas e marcas de provedor se alinham entre si, e os nomes começam na mesma coluna.
 */
export function NavItem({
  icon,
  leading,
  accessory,
  detail,
  facts,
  spoken,
  height = 'compact',
  label,
  emphasis = false,
  whole = false,
  active,
  onPress,
  menu,
}: NavItemProps): ReactElement {
  const [asked, setAsked] = useState(false);
  // O realce: o item aberto fica aceso; os outros acendem ao passar o mouse.
  const shade = active ? 'bg-line text-text' : 'text-muted hover:bg-line hover:text-text';
  const item = (
    <button
      aria-current={active ? 'page' : undefined}
      aria-label={spoken}
      className={`flex shrink-0 items-center gap-3 rounded-lg px-2.5 text-left text-sm transition-colors ${HEIGHTS[height]} ${accessory ? 'min-w-0 flex-1' : shade}`}
      onClick={() => {
        setAsked(false);
        onPress();
      }}
      type="button"
    >
      {leadingOf(height, leading, icon)}
      <Name detail={detail} emphasis={emphasis} facts={facts} label={label} whole={whole} />
    </button>
  );
  const line = withAccessory(item, accessory, shade);
  if (menu === undefined) return line;
  return (
    <div
      className="relative flex shrink-0 flex-col"
      onContextMenu={(event) => {
        event.preventDefault();
        setAsked(true);
      }}
    >
      {line}
      {asked && <Menu {...menu} onDismiss={() => setAsked(false)} />}
    </div>
  );
}
