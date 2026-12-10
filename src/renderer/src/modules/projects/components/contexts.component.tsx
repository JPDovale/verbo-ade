import type { ReactElement, ReactNode } from 'react';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Strip } from '../../../design-system/primitives/strip.primitive';
import { Tab } from '../../../design-system/primitives/tab.primitive';
import type { Contexts } from '../hooks/use-contexts.hook';
import type { Place } from '../hooks/use-place.hook';
import { useWording } from '../hooks/use-wording.hook';

export interface ContextsProps {
  readonly place: Place;
  readonly contexts: Contexts;
  /** O sinal do estado mais urgente dos chats de um contexto (pela chave), se algum. */
  readonly markOf?: ((key: string) => ReactNode) | undefined;
  /** Os contextos em que um agente mexeu no navegador desde a última vez que a pessoa os abriu. */
  readonly browsing?: readonly string[] | undefined;
}

/**
 * A faixa de contextos, logo depois da marca na barra de título: a aba Pessoal, fixa e primeira, e
 * uma aba por projeto aberto que não é pasta de outro, na ordem em que foram abertos; a do contexto
 * atual fica destacada, e tocar numa troca o contexto (a barra lateral e as janelas passam a ser as
 * dele). As outras mostram o sinal do que pede a pessoa nelas (uma aprovação, uma pergunta, um chat
 * terminado sem ser visto) e se um agente delas mexeu no navegador. O + abre uma pasta como um
 * contexto novo. Nenhuma aba se fecha por aqui. Enquanto os projetos não chegam, a faixa espera.
 */
export function ContextsComponent({
  place,
  contexts,
  markOf,
  browsing = [],
}: ContextsProps): ReactElement {
  const wording = useWording();
  if (place.loading) return <></>;
  return (
    <Strip label={wording.contexts} variant="title">
      {contexts.list.map(({ key, project }) => {
        const current = key === place.key;
        return (
          <Tab
            active={current}
            icon={project ? 'folder' : 'chats'}
            key={key}
            label={project?.name ?? wording.personal}
            mark={
              !current && (
                <>
                  {markOf?.(key)}
                  {browsing.includes(key) && <Dot label={wording.browsing} tone="info" />}
                </>
              )
            }
            onPress={() => place.choose(key === '' ? undefined : key)}
          />
        );
      })}
      <IconButton
        icon="add"
        label={wording.newContext}
        onPress={() => place.open(wording.newContext)}
        shape="tiny"
      />
    </Strip>
  );
}
