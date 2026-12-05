import { updatesEvents } from '../../../../../shared/contracts/updates.contract';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

export interface Update {
  /** A versão nova já baixada, pronta para instalar; `null` sem nenhuma. */
  readonly ready: string | null;
  /** Reinicia o app para instalar a versão pronta. */
  readonly install: () => void;
}

/** A chave do recurso no store. */
const KEY = 'updates/ready';

/** A versão pronta (`null`: nenhuma), relida a cada `updates:changed`; uma leitura que falha deixa a de antes. */
const RESOURCE: Resource<string | null> = {
  load: (current) =>
    window.verbo.updates.state({}).then((result) => {
      if (!result.ok) return current ?? null;
      return result.value.status === 'ready' ? result.value.version : null;
    }),
  watch: [{ channel: updatesEvents.changed.channel }],
};

/**
 * A atualização do app vista da barra de título: o processo principal procura e baixa as versões
 * novas sozinho e avisa quando o estado muda (`updates:changed`); aqui se lê se há uma pronta.
 */
export function useUpdate(): Update {
  const ready = useResources([KEY], () => RESOURCE).values.get(KEY) ?? null;
  return { ready, install: () => void window.verbo.updates.install({}) };
}
