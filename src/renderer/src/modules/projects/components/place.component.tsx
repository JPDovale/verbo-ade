import type { ReactElement, ReactNode } from 'react';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import { Skeleton } from '../../../design-system/primitives/skeleton.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Place, PlaceGroup } from '../hooks/use-place.hook';
import { useWording } from '../hooks/use-wording.hook';

/** Se os projetos ou os sandboxes deles ainda não chegaram. */
function arriving(place: Place): boolean {
  return place.loading || place.sandboxes.state.status === 'loading';
}

/**
 * O que a barra lateral mostra: só o lugar escolhido na faixa de contextos da barra de título (a pasta pessoal
 * ou um projeto aberto nesta máquina). Quem chama desenha o que é dele. Enquanto os projetos, os
 * sandboxes deles ou o que quem chama ainda espera (os chats) não chegam, fica o esboço, em vez de
 * aparecer aos pedaços. Embaixo do esboço ou no lugar dele, por que um projeto não abriu ou por que a
 * lista não veio.
 */
export function PlaceComponent({
  place,
  loading = false,
  children,
}: {
  readonly place: Place;
  /** Quem chama ainda espera o que vai dentro do lugar (os chats): fica o esboço. */
  readonly loading?: boolean | undefined;
  /** O que a barra mostra do lugar escolhido. */
  readonly children: (group: PlaceGroup) => ReactNode;
}): ReactElement {
  const wording = useWording();
  return (
    <>
      {place.error !== undefined && (
        <NavSection level="block">
          <Text size="small" tone="danger">
            {place.error}
          </Text>
        </NavSection>
      )}
      {place.opened.state.status === 'failed' && (
        <NavSection level="block">
          <Text size="small" tone="danger">
            {wording.projectsFailed}
          </Text>
        </NavSection>
      )}
      {loading || arriving(place) ? (
        <NavSection level="block">
          <Skeleton rows={4} />
        </NavSection>
      ) : (
        children(place.group)
      )}
    </>
  );
}
