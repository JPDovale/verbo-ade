import type { ReactElement } from 'react';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Place } from '../hooks/use-place.hook';
import { useWording } from '../hooks/use-wording.hook';

/** O id da pasta pessoal na lista (os projetos vão pela raiz). */
const PERSONAL = '';

/** Uma linha da lista: o nome e, miúdo ao lado, a pasta pessoal ou quem é a pessoa no projeto. */
function Line({ name, detail }: { readonly name: string; readonly detail: string }): ReactElement {
  return (
    <Stack direction="row" gap="small">
      <Text inline>{name}</Text>
      <Text inline size="small" tone="faint">
        {detail}
      </Text>
    </Stack>
  );
}

/**
 * O seletor de contexto, ao lado da marca na barra de título: mostra o projeto escolhido (ou a pasta
 * pessoal) e abre a lista de todos os abertos nesta máquina, com abrir outro projeto no topo;
 * escolher um troca o que a barra lateral e a de atividades mostram.
 */
export function SwitcherComponent({ place }: { readonly place: Place }): ReactElement {
  const wording = useWording();
  // Enquanto os projetos não chegam, não se sabe qual está escolhido: o seletor espera.
  if (place.loading) return <></>;
  const projects = place.opened.state.status === 'ready' ? place.opened.state.projects : [];
  const { current } = place;
  return (
    <Dropdown
      actions={[
        {
          id: 'open',
          icon: 'add',
          label: wording.openProject,
          onChoose: () => place.open(wording.openProject),
        },
      ]}
      items={[
        {
          id: PERSONAL,
          content: <Line detail={wording.personalDetail} name={wording.personal} />,
        },
        ...projects.map((one) => ({
          id: one.path,
          content: <Line detail={one.person ?? wording.noPerson} name={one.name} />,
        })),
      ]}
      label={wording.place}
      onChoose={(id) => place.choose(id === PERSONAL ? undefined : id)}
      selected={current?.path ?? PERSONAL}
      value={<Text inline>{current?.name ?? wording.personal}</Text>}
      variant="header"
    />
  );
}
