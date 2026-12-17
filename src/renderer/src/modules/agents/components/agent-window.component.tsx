import { useState, type ReactElement, type ReactNode } from 'react';
import { Window, type WindowMoves } from '../../../design-system/patterns/window.pattern';
import { Avatar } from '../../../design-system/primitives/avatar.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Segmented } from '../../../design-system/primitives/segmented.primitive';
import { Sheet } from '../../../design-system/primitives/sheet.primitive';
import { Strip } from '../../../design-system/primitives/strip.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Seats } from '../../projects/hooks/use-seats.hook';
import { SectionComponent as TriggersComponent } from '../../triggers/components/section.component';
import { useEditor, type AgentEditor } from '../hooks/use-editor.hook';
import { useWording } from '../hooks/use-wording.hook';
import { AccessComponent } from './access.component';
import { ApprovalComponent } from './approval.component';
import { EvalsComponent } from './evals.component';
import { ExecutionComponent } from './execution.component';
import { IdentityComponent } from './identity.component';
import { PromptComponent } from './prompt.component';
import { RulesComponent } from './rules.component';
import { RunsComponent } from './runs.component';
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

type View = 'prompt' | 'settings';

/** O cabeçalho: o rosto e o nome como estão no rascunho, e os botões de maximizar e fechar. */
function Header({
  editor,
  seed,
  close,
}: {
  readonly editor: AgentEditor;
  readonly seed: string;
  readonly close: ReactNode;
}): ReactElement {
  const { draft } = editor.draft;
  return (
    <>
      <Avatar color={draft.color} icon={draft.icon} seed={seed} size="small" />
      <Text inline>{draft.name.trim() || seed}</Text>
      <Spacer />
      {close}
    </>
  );
}

/**
 * Os controles, dentro do quadro, em cima do conteúdo: a troca entre o prompt e as configurações e,
 * do outro lado, o aviso do que falta salvar, a conta da execução e o salvar.
 */
function Controls({
  editor,
  view,
  onView,
  onConnect,
}: {
  readonly editor: AgentEditor;
  readonly view: View;
  readonly onView: (view: View) => void;
  readonly onConnect: () => void;
}): ReactElement {
  const wording = useWording();
  return (
    <Strip variant="frame">
      <Segmented
        label={wording.viewsLabel}
        onChoose={(id) => onView(id === 'settings' ? 'settings' : 'prompt')}
        options={[
          { id: 'prompt', name: wording.views.prompt },
          { id: 'settings', name: wording.views.settings },
        ]}
        selected={view}
      />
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
      <ExecutionComponent
        account={editor.account}
        onConnect={onConnect}
        provider={editor.draft.harness?.id ?? ''}
      />
      <Button
        disabled={!editor.dirty || editor.saving || !editor.draft.agent || editor.evals.loading}
        onPress={() => void editor.save()}
        variant="primary"
      >
        {wording.save}
      </Button>
    </Strip>
  );
}

/**
 * Um agente aberto, já em edição, em duas telas. No prompt, só a caixa,
 * como a de um chat, com o modelo, o esforço e as permissões embaixo. Nas configurações, numa coluna:
 * quem ele é (o rosto, o nome, a descrição), a regra de cada ferramenta, os servidores MCP, os evals
 * e, num projeto, os gatilhos. Em cima do conteúdo, dentro do quadro, a troca entre as duas, a conta
 * com que ele roda para a pessoa e um salvar só, que grava tudo, a conta junto.
 */
export function AgentWindowComponent(props: AgentWindowProps): ReactElement {
  const { agent, project, seats } = props;
  const editor = useEditor(agent, project, props.onSave, seats);
  const [view, setView] = useState<View>('prompt');
  const { draft } = editor;
  return (
    <Window
      fill
      header={<Header close={props.close} editor={editor} seed={agent.slug} />}
      moves={props.moves}
    >
      <Controls editor={editor} onConnect={props.onConnect} onView={setView} view={view} />
      {view === 'prompt' ? (
        <Sheet>
          {editor.error !== null && <Text tone="danger">{editor.error}</Text>}
          <PromptComponent
            controls={<RunsComponent editor={draft} onConnect={props.onConnect} />}
            onChange={(prompt) => draft.change({ prompt })}
            value={draft.draft.prompt}
          />
        </Sheet>
      ) : (
        <Sheet narrow>
          {editor.error !== null && <Text tone="danger">{editor.error}</Text>}
          <IdentityComponent editor={draft} seed={agent.slug} />
          {project !== undefined && seats && <RuntimeComponent agent={agent} mine={seats.mine} />}
          <RulesComponent editor={draft} />
          <AccessComponent editor={draft} />
          {project !== undefined && <ApprovalComponent editor={draft} />}
          <EvalsComponent evals={editor.evals} />
          {project !== undefined && (
            <TriggersComponent agent={agent} onOpen={props.onOpen} project={project} />
          )}
        </Sheet>
      )}
    </Window>
  );
}
