import type { ReactElement, ReactNode } from 'react';
import { Icon, type IconName } from './icon.primitive';

const HEIGHTS = {
  /** As páginas de uma seção (as configurações). */
  compact: 'h-9',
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
  readonly height?: keyof typeof HEIGHTS;
  readonly label: string;
  /** O nome em destaque (peso 500, na cor do texto): algo ali pede a atenção da pessoa. */
  readonly emphasis?: boolean;
  readonly active: boolean;
  readonly onPress: () => void;
}

function leadingOf(
  height: keyof typeof HEIGHTS,
  leading: ReactNode,
  icon: IconName | undefined,
): ReactNode {
  if (leading !== undefined && height === 'roomy')
    return <span className="flex size-10 shrink-0 items-center justify-center">{leading}</span>;
  return leading ?? (icon && <Icon name={icon} size="small" />);
}

/**
 * Um item de uma Sidebar: o ícone (ou um desenho) e, ao lado, o nome com, embaixo, uma linha discreta
 * se houver; o aberto fica destacado. Num item alto, o desenho fica no centro de um quadrado fixo:
 * mascotes, salas e marcas de provedor se alinham entre si, e os nomes começam na mesma coluna.
 */
export function NavItem({
  icon,
  leading,
  accessory,
  detail,
  height = 'compact',
  label,
  emphasis = false,
  active,
  onPress,
}: NavItemProps): ReactElement {
  // O realce: o item aberto fica aceso; os outros acendem ao passar o mouse.
  const shade = active ? 'bg-line text-text' : 'text-muted hover:bg-line hover:text-text';
  const item = (
    <button
      aria-current={active ? 'page' : undefined}
      className={`flex shrink-0 items-center gap-3 rounded-lg px-2.5 text-left text-sm transition-colors ${HEIGHTS[height]} ${accessory ? 'min-w-0 flex-1' : shade}`}
      onClick={onPress}
      type="button"
    >
      {leadingOf(height, leading, icon)}
      <span className="flex min-w-0 flex-col">
        <span className={emphasis ? 'truncate font-medium text-text' : 'truncate'}>{label}</span>
        {detail && <span className="truncate text-xs text-faint">{detail}</span>}
      </span>
    </button>
  );
  if (accessory === undefined) return item;
  // Com uma ação, quem acende é a linha inteira (a ação junto), para ela não ficar fora do realce.
  return (
    <div
      className={`flex shrink-0 items-center gap-1.5 rounded-lg pr-2 transition-colors ${shade}`}
    >
      {item}
      {accessory}
    </div>
  );
}
