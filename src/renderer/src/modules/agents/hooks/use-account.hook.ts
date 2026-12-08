import { useState } from 'react';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import type { Seats } from '../../projects/hooks/use-seats.hook';

/** As contas para o seletor do modelo: todas, a escolhida e como escolher. */
interface Choice {
  readonly all: readonly Connection[];
  readonly account: string | undefined;
  readonly chooseAccount: (id: string) => void;
}

export interface AgentAccount {
  /**
   * As contas para o seletor do modelo: num projeto, com quem a pessoa é no git, todas as desta
   * máquina; fora dele (ou sem a pessoa), nenhuma, e o seletor mostra só os provedores.
   */
  readonly accounts: Choice | undefined;
  /** O provedor do modelo não tem conta conectada nesta máquina. */
  readonly missing: boolean;
  /** O provedor tem mais de uma conta e nenhuma foi escolhida: o agente não roda. */
  readonly pending: boolean;
  /** A conta escolhida aqui é outra que a gravada no arquivo da pessoa. */
  readonly dirty: boolean;
  /** Grava a conta escolhida no arquivo da pessoa: o erro, se não deu. */
  readonly save: () => Promise<string | undefined>;
  /** Volta à conta gravada. */
  readonly discard: () => void;
}

/** O que o arquivo da pessoa e as contas da máquina dizem do agente, sem a escolha feita aqui. */
interface Standing {
  readonly ready: boolean;
  readonly all: readonly Connection[];
  readonly saved: string | undefined;
  /** As contas do provedor do modelo: a primeira e, se houver, a segunda. */
  readonly first: Connection | undefined;
  readonly second: Connection | undefined;
}

function standingOf(
  slug: string,
  provider: string | undefined,
  project: string | undefined,
  seats: Seats | undefined,
): Standing {
  const state = seats?.mine.state;
  const ready = project !== undefined && state?.status === 'ready' && Boolean(state.person);
  const all = seats?.connections ?? [];
  const [first, second] = all.filter((connection) => connection.provider === provider);
  const saved = ready && state?.status === 'ready' ? state.accounts[slug] : undefined;
  return { ready, all, saved, first, second };
}

/** A conta sem escolha aqui: a gravada, se é do provedor; senão a única dele (nenhuma, com várias). */
function fallbackOf({ all, saved, first, second }: Standing): string | undefined {
  const own = all.find((connection) => connection.id === saved);
  if (own && own.provider === first?.provider) return saved;
  return second === undefined ? first?.id : undefined;
}

/**
 * A conta com que o agente roda para a pessoa, escolhida junto com o modelo: a escolhida aqui, a
 * gravada em `.verbo/people/<pessoa>.yaml` ou, quando o provedor do modelo tem uma conta só, ela. Grava
 * com o salvar da janela, junto do agente.
 */
export function useAccount(
  slug: string,
  provider: string | undefined,
  project: string | undefined,
  seats: Seats | undefined,
): AgentAccount {
  const [chosen, setChosen] = useState<string>();
  const standing = standingOf(slug, provider, project, seats);
  const { ready, all, saved } = standing;
  const account = chosen ?? fallbackOf(standing);
  const dirty = chosen !== undefined && chosen !== saved;
  return {
    missing: ready && all.length > 0 && standing.first === undefined,
    pending: ready && standing.second !== undefined && account === undefined,
    accounts: ready ? { all, account, chooseAccount: setChosen } : undefined,
    dirty,
    save: async () => {
      if (!dirty || !seats || chosen === undefined) return;
      const failed = await seats.mine.pick(slug, chosen);
      if (!failed) setChosen(undefined);
      return failed?.message;
    },
    discard: () => setChosen(undefined),
  };
}
