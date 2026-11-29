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
  /** Uma linha discreta embaixo do nome (o codinome de um agente). */
  readonly detail?: string | undefined;
  readonly height?: keyof typeof HEIGHTS;
  readonly label: string;
  readonly active: boolean;
  readonly onPress: () => void;
}

/**
 * Um item de uma Sidebar: o ícone (ou um desenho) e, ao lado, o nome com, embaixo, uma linha discreta
 * se houver; o aberto fica destacado. Num item alto, o desenho fica no centro de um quadrado fixo:
 * mascotes, salas e marcas de provedor se alinham entre si, e os nomes começam na mesma coluna.
 */
export function NavItem({
  icon,
  leading,
  detail,
  height = 'compact',
  label,
  active,
  onPress,
}: NavItemProps): ReactElement {
  return (
    <button
      aria-current={active ? 'page' : undefined}
      className={`flex shrink-0 items-center gap-3 rounded-lg px-2.5 text-left text-sm transition-colors ${HEIGHTS[height]} ${active ? 'bg-line text-text' : 'text-muted hover:bg-line hover:text-text'}`}
      onClick={onPress}
      type="button"
    >
      {leading !== undefined && height === 'roomy' ? (
        <span className="flex size-10 shrink-0 items-center justify-center">{leading}</span>
      ) : (
        (leading ?? (icon && <Icon name={icon} size="small" />))
      )}
      <span className="flex min-w-0 flex-col">
        <span className="truncate">{label}</span>
        {detail && <span className="truncate text-xs text-faint">{detail}</span>}
      </span>
    </button>
  );
}
