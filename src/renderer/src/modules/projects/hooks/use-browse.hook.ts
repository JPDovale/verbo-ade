import { useEffect, useState } from 'react';
import type { Browsed } from '../../../../../shared/schemas/remote.schema';

export interface Browse {
  /** A última pasta lida (fica à mostra enquanto outra carrega, ou se a pedida não se leu). */
  readonly browsed: Browsed | undefined;
  readonly loading: boolean;
  /** Por que a última pasta pedida não se leu (não existe, sem permissão). */
  readonly error: string | undefined;
  /** Vai para uma pasta da máquina (sem caminho, a pasta pessoal de lá). */
  readonly go: (path: string | null) => void;
}

interface Read {
  readonly browsed: Browsed | undefined;
  readonly loading: boolean;
  readonly error: string | undefined;
}

/**
 * As pastas da máquina em foco, uma de cada vez, para escolher a de um projeto sem o diálogo do
 * sistema (que só enxerga este aparelho): começa na pasta pessoal de lá e vai para onde a pessoa
 * mandar. Uma resposta que chega depois de outra pasta ter sido pedida é descartada.
 */
export function useBrowse(): Browse {
  // Um objeto novo a cada pedido: pedir a mesma pasta de novo (depois de um erro) relê.
  const [target, setTarget] = useState<{ readonly path: string | null }>({ path: null });
  const [read, setRead] = useState<Read>({ browsed: undefined, loading: true, error: undefined });
  useEffect(() => {
    let stale = false;
    void window.verbo.projects.browse({ path: target.path }).then((found) => {
      if (stale) return;
      setRead((last) =>
        found.ok
          ? { browsed: found.value, loading: false, error: undefined }
          : { browsed: last.browsed, loading: false, error: found.error.message },
      );
    });
    return () => {
      stale = true;
    };
  }, [target]);
  return {
    ...read,
    go: (path) => {
      setRead((last) => ({ ...last, loading: true }));
      setTarget({ path });
    },
  };
}
