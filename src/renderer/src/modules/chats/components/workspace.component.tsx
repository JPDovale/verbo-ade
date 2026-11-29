import type { ReactElement } from 'react';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import { useSandboxes } from '../../projects/hooks/use-sandboxes.hook';
import { useWording } from '../hooks/use-wording.hook';

/** A escolha de um sandbox novo (nenhum id de sandbox tem `+`). */
const NEW = '+new';

export interface WorkspaceProps {
  /** O projeto do chat (a raiz dele). */
  readonly project: string;
  /** O chat aberto: onde ele trabalha já está decidido. Sem ele, um chat novo, que escolhe. */
  readonly chat?: Chat | undefined;
  /** A escolha do chat novo: vazia (a pasta do projeto), o id de um sandbox ou `+new`. */
  readonly selected: string;
  readonly onChoose: (choice: string) => void;
}

/**
 * Onde o chat trabalha, dentro da caixa de mensagem: num chat novo, a escolha entre a pasta do
 * projeto, os sandboxes dele (pela branch) e um novo; num chat aberto, só o nome do lugar, que não
 * muda mais.
 */
export function WorkspaceComponent({
  project,
  chat,
  selected,
  onChoose,
}: WorkspaceProps): ReactElement {
  const wording = useWording();
  const own = useSandboxes()
    .of(project)
    .flatMap(({ id, path, branch }) =>
      path === project || branch === null ? [] : [{ id, path, branch }],
    );
  if (chat) {
    // Um chat antigo pode ter a pasta de um sandbox como projeto, sem a cópia anotada.
    const folder = own.find(({ path }) => path === chat.project);
    return (
      <Text inline size="small" tone="faint">
        {chat.worktree?.branch ?? folder?.branch ?? wording.projectFolder}
      </Text>
    );
  }
  const options = [
    { id: '', name: wording.projectFolder },
    ...own.map(({ id, branch }) => ({ id, name: branch })),
    { id: NEW, name: wording.newSandbox },
  ];
  return (
    <Dropdown
      heading={{ title: wording.workspace, hint: wording.workspaceHint }}
      items={options.map(({ id, name }) => ({ id, content: <Text inline>{name}</Text> }))}
      label={wording.workspace}
      onChoose={onChoose}
      selected={selected}
      value={
        <Text inline size="small" tone="muted">
          {options.find(({ id }) => id === selected)?.name ?? wording.projectFolder}
        </Text>
      }
      variant="chip"
    />
  );
}
