import type { ReactElement } from 'react';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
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

export interface SwitcherProps {
  readonly place: Place;
  /** Abre as configurações do projeto escolhido (a raiz dele). */
  readonly onSettings: (root: string) => void;
  /** O projeto foi fechado: a raiz e os sandboxes dele (as janelas dele saem da tela). */
  readonly onClose: (root: string, sandboxes: readonly Sandbox[]) => void;
}

/**
 * O seletor de contexto, ao lado da marca na barra de título: mostra o projeto escolhido (ou a pasta
 * pessoal) e abre a lista de todos os abertos nesta máquina; escolher um troca o que a barra lateral
 * e a de atividades mostram. No pé da lista, abrir outro projeto e, com um projeto escolhido, as
 * configurações dele e fechá-lo (só o tira da lista; os arquivos ficam).
 */
export function SwitcherComponent({ place, onSettings, onClose }: SwitcherProps): ReactElement {
  const wording = useWording();
  // Enquanto os projetos não chegam, não se sabe qual está escolhido: o seletor espera.
  if (place.loading) return <></>;
  const projects = place.opened.state.status === 'ready' ? place.opened.state.projects : [];
  const { current } = place;
  const project =
    current === undefined
      ? []
      : [
          {
            id: 'settings',
            icon: 'settings',
            label: wording.projectSettings,
            onChoose: () => onSettings(current.path),
          } as const,
          {
            id: 'close',
            icon: 'close',
            tone: 'danger',
            label: wording.closeProject(current.name),
            onChoose: () => {
              onClose(current.path, place.sandboxes.of(current.path));
              place.close(current.path);
            },
          } as const,
        ];
  return (
    <Dropdown
      actions={[
        {
          id: 'open',
          icon: 'add',
          label: wording.openProject,
          onChoose: () => place.open(wording.openProject),
        },
        ...project,
      ]}
      heading={{ title: wording.place, hint: wording.placeHint }}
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
