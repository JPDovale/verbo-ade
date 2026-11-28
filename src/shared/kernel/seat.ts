/** Uma conta, pelo que importa para escolher: quem é e de que provedor. */
interface Account {
  readonly id: string;
  readonly provider: string;
}

/**
 * A conta com que um agente roda: pronta (a escolhida, ou a única do provedor), pendente (mais de
 * uma conta do provedor e nenhuma escolhida, com as opções) ou faltando (nenhuma conta do provedor).
 */
export type Seat =
  | { readonly status: 'ready'; readonly connection: string }
  | { readonly status: 'pending'; readonly options: readonly string[] }
  | { readonly status: 'missing' };

/**
 * A conta de um agente que roda no provedor: a escolhida, se ainda existe e é do provedor; senão, a
 * única conta dele; com mais de uma, fica pendente até a pessoa escolher.
 */
export function seatOf(provider: string, accounts: readonly Account[], chosen?: string): Seat {
  const fits = accounts.filter((account) => account.provider === provider).map(({ id }) => id);
  if (chosen !== undefined && fits.includes(chosen)) return { status: 'ready', connection: chosen };
  const [only, ...others] = fits;
  if (only === undefined) return { status: 'missing' };
  return others.length === 0
    ? { status: 'ready', connection: only }
    : { status: 'pending', options: fits };
}
