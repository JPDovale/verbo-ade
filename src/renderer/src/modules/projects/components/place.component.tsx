import { Fragment, useState, type ReactElement, type ReactNode } from 'react';
import type { NavGroupProps } from '../../../design-system/primitives/nav-group.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Project } from '../../../../../shared/schemas/project.schema';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { useOpened } from '../hooks/use-opened.hook';
import { useSandboxes } from '../hooks/use-sandboxes.hook';
import { useWording } from '../hooks/use-wording.hook';

/** Um grupo da barra: a pasta pessoal ou um projeto aberto. */
export interface PlaceGroup {
  /** A raiz do projeto; sem ela, a pasta pessoal (`~/.verbo-ade`). */
  readonly root: string | undefined;
  readonly sandboxes: readonly Sandbox[];
  /** O cabeçalho do grupo: o nome, o detalhe e as ações do clique direito. */
  readonly header: Pick<NavGroupProps, 'title' | 'detail' | 'menu'>;
}

/** As ações do clique direito num projeto: a pasta dele, as configurações e fechar. */
function menuOf(
  project: Project,
  wording: ReturnType<typeof useWording>,
  actions: { readonly settings: () => void; readonly close: () => void },
): NavGroupProps['menu'] {
  return {
    hint: project.path,
    items: [
      {
        id: 'settings',
        icon: 'settings',
        label: wording.projectSettings,
        onChoose: actions.settings,
      },
      {
        id: 'close',
        icon: 'close',
        tone: 'danger',
        label: wording.closeProject(project.name),
        onChoose: actions.close,
      },
    ],
  };
}

/**
 * Os espaços da barra lateral: a pasta pessoal e cada repositório aberto nesta máquina (com a
 * `.verbo`), todos à vista. Quem chama desenha o grupo de cada um, com o cabeçalho que vem daqui; o
 * clique direito num projeto abre as ações dele: as configurações e fechar (que só o tira da lista).
 */
export function PlaceComponent({
  onClose,
  onSettings,
  renderTop,
  children,
}: {
  /** O que fica acima dos espaços; `openProject` pede uma pasta no diálogo do sistema e a abre. */
  readonly renderTop?: ((openProject: () => void) => ReactNode) | undefined;
  /** Um projeto foi fechado: a raiz e os sandboxes dele. */
  readonly onClose?: ((root: string, sandboxes: readonly Sandbox[]) => void) | undefined;
  /** Abre as configurações de um projeto (a raiz dele). */
  readonly onSettings?: ((root: string) => void) | undefined;
  /** O grupo de um espaço. */
  readonly children: (group: PlaceGroup) => ReactNode;
}): ReactElement {
  const wording = useWording();
  const projects = useOpened();
  const sandboxes = useSandboxes();
  const [error, setError] = useState<string | undefined>();
  const listed = projects.state.status === 'ready' ? projects.state.projects : [];
  const openProject = (): void =>
    void projects.open(wording.openProject).then((opened) => setError(opened.error?.message));
  return (
    <>
      {renderTop?.(openProject)}
      {error !== undefined && (
        <Text size="small" tone="danger">
          {error}
        </Text>
      )}
      {projects.state.status === 'failed' && (
        <Text size="small" tone="danger">
          {wording.projectsFailed}
        </Text>
      )}
      {children({
        root: undefined,
        sandboxes: [],
        header: { title: wording.personal, detail: wording.personalDetail },
      })}
      {listed.map((project) => {
        const own = sandboxes.of(project.path);
        return (
          <Fragment key={project.path}>
            {children({
              root: project.path,
              sandboxes: own,
              header: {
                title: project.name,
                detail: project.person ?? wording.noPerson,
                menu: menuOf(project, wording, {
                  settings: () => onSettings?.(project.path),
                  close: () => {
                    onClose?.(project.path, own);
                    void projects.remove(project.path);
                  },
                }),
              },
            })}
          </Fragment>
        );
      })}
    </>
  );
}
