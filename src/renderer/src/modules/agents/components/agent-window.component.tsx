import { useState, type ReactElement, type ReactNode } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Window, type WindowMoves } from '../../../design-system/patterns/window.pattern';
import { Avatar } from '../../../design-system/primitives/avatar.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Columns } from '../../../design-system/primitives/columns.primitive';
import { Disclosure } from '../../../design-system/primitives/disclosure.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useText } from '../../language/hooks/use-text.hook';
import type { Seats } from '../../projects/hooks/use-seats.hook';
import { SectionComponent as TriggersComponent } from '../../triggers/components/section.component';
import { useEditor, type AgentEditor } from '../hooks/use-editor.hook';
import { useWording } from '../hooks/use-wording.hook';
import { AccessComponent } from './access.component';
import { EvalsComponent } from './evals.component';
import { IdentityComponent } from './identity.component';
import { ModelComponent } from './model.component';
import { PermissionsComponent } from './permissions.component';
import { PromptComponent } from './prompt.component';
import { RuntimeComponent } from './runtime.component';

export interface AgentWindowProps {
  readonly agent: Agent;
  /** O projeto do agente (a pasta dele); sem ele, a pasta pessoal. */
  readonly project: string | undefined;
  /** Grava o agente com os scripts dos evals: o erro, se não deu (`null`, se deu). */
  readonly onSave: (agent: Agent, scripts: Record<string, string>) => Promise<string | null>;
  /** Leva às conexões, quando falta a conta de um provedor. */
  readonly onConnect: () => void;
  /** Abre o chat de uma execução de um gatilho (sem tirar esta janela da tela). */
  readonly onOpen: (chat: string, project: string) => void;
  /** Num projeto, como os agentes rodam para a pessoa e com que conta. */
  readonly seats?: Seats | undefined;
  /** Os botões de maximizar e fechar, no canto do cabeçalho. */
  readonly close: ReactNode;
  readonly moves?: WindowMoves | undefined;
}

/** O cabeçalho: o rosto e o nome como estão no rascunho, o aviso do que falta salvar e o salvar. */
function Header({
  editor,
  seed,
  close,
}: {
  readonly editor: AgentEditor;
  readonly seed: string;
  readonly close: ReactNode;
}): ReactElement {
  const wording = useWording();
  const { draft } = editor.draft;
  return (
    <>
      <Avatar color={draft.color} icon={draft.icon} seed={seed} size="small" />
      <Text inline>{draft.name.trim() || seed}</Text>
      {draft.codename !== '' && draft.codename !== draft.name.trim() && (
        <Text inline size="small" tone="faint">
          {draft.codename}
        </Text>
      )}
      <Spacer />
      {editor.dirty && (
        <>
          <Text inline size="small" tone="muted">
            {wording.unsaved}
          </Text>
          <Button disabled={editor.saving} onPress={editor.discard}>
            {wording.discard}
          </Button>
        </>
      )}
      {editor.saved && (
        <Text inline size="small" tone="muted">
          {wording.saved}
        </Text>
      )}
      <Button
        disabled={!editor.dirty || editor.saving || !editor.draft.agent || editor.evals.loading}
        onPress={() => void editor.save()}
        variant="primary"
      >
        {wording.save}
      </Button>
      {close}
    </>
  );
}

/** As permissões, fechadas numa linha com quantas escolhas há (são longas para a coluna do lado). */
function Permissions({ editor }: { readonly editor: AgentEditor }): ReactElement {
  const text = useText();
  const wording = useWording();
  const [open, setOpen] = useState(false);
  const harness = editor.draft.harness;
  const count = (harness?.settings.length ?? 0) + (harness?.rules?.tools.length ?? 0);
  return (
    <Disclosure
      label={text.permissions}
      onToggle={() => setOpen(!open)}
      open={open}
      summary={
        <>
          <Text inline size="small">
            {text.permissions}
          </Text>
          <Text inline size="small" tone="faint">
            {wording.permissionsSummary(count)}
          </Text>
        </>
      }
    >
      <PermissionsComponent editor={editor.draft} />
    </Disclosure>
  );
}

/**
 * Um agente aberto, já em edição: à esquerda, quem ele é (o rosto, que troca o ícone e a cor, o
 * nome, a descrição) e o prompt, lido formatado ou editado com a prévia ao lado; à direita (embaixo,
 * numa janela estreita), como ele roda, as permissões, os servidores MCP, os evals e, num projeto,
 * como ele roda para a pessoa e os gatilhos que o chamam. Um salvar só, no cabeçalho, grava tudo.
 */
export function AgentWindowComponent(props: AgentWindowProps): ReactElement {
  const wording = useWording();
  const { agent, project } = props;
  const editor = useEditor(agent, project, props.onSave);
  const { draft } = editor;
  return (
    <Window
      header={<Header close={props.close} editor={editor} seed={agent.slug} />}
      moves={props.moves}
    >
      {editor.error !== null && <Text tone="danger">{editor.error}</Text>}
      <Columns
        main={
          <>
            <IdentityComponent editor={draft} seed={agent.slug} />
            <PromptComponent
              onChange={(prompt) => draft.change({ prompt })}
              value={draft.draft.prompt}
            />
          </>
        }
        side={
          <>
            <Field title={wording.howItRuns}>
              <Card>
                <ModelComponent editor={draft} onConnect={props.onConnect} />
              </Card>
              <Permissions editor={editor} />
            </Field>
            {project !== undefined && props.seats && (
              <RuntimeComponent agent={agent} mine={props.seats.mine} onConnect={props.onConnect} />
            )}
            <AccessComponent editor={draft} />
            <EvalsComponent evals={editor.evals} />
            {project !== undefined && (
              <TriggersComponent agent={agent} onOpen={props.onOpen} project={project} />
            )}
          </>
        }
      />
    </Window>
  );
}
