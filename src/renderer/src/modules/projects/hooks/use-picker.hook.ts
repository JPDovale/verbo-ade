import { createContext, useContext, type Provider } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';

/** Pede uma pasta à pessoa no seletor do app: o caminho escolhido, ou `null` quando ela desiste. */
type Ask = (title: string) => Promise<string | null>;

const Asking = createContext<Ask | undefined>(undefined);

/**
 * Como a pasta de um projeto (ou de um contexto) é pedida à pessoa. Com a máquina local em foco, pelo
 * diálogo de pasta do sistema; com uma remota, ele só enxerga o disco deste aparelho, então quem
 * monta a árvore da máquina dá, pelo `Provider`, o seletor do próprio app, que navega as pastas de
 * lá. Quem pede (`pick`) recebe o mesmo dos dois: o caminho, `null` quando a pessoa cancela, ou o erro.
 */
export function usePicker(): {
  readonly pick: (title: string) => Promise<Result<{ path: string | null }, AppError>>;
  readonly Provider: Provider<Ask | undefined>;
} {
  const ask = useContext(Asking);
  return {
    pick: (title) =>
      ask === undefined
        ? window.verbo.window.folder({ title })
        : ask(title).then((path) => ok({ path })),
    Provider: Asking.Provider,
  };
}
