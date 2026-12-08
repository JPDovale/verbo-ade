import { useState, type ReactElement, type ReactNode } from 'react';
import { Window, type WindowMoves } from '../../../design-system/patterns/window.pattern';
import { Avatar } from '../../../design-system/primitives/avatar.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { Workbench } from '../../../design-system/primitives/workbench.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Seats } from '../../projects/hooks/use-seats.hook';
import { useWording as useProjectWording } from '../../projects/hooks/use-wording.hook';
import { SectionComponent as TriggersComponent } from '../../triggers/components/section.component';
import { useEditor, type AgentEditor } from '../hooks/use-editor.hook';
import { useRuntimeLabel } from '../hooks/use-runtime-label.hook';
import { useWording } from '../hooks/use-wording.hook';
import { AccessComponent } from './access.component';
import { EvalsComponent } from './evals.component';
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

/** Os avisos da conta, embaixo da caixa: nenhuma do provedor do modelo, ou várias e nenhuma escolhida. */
function AccountNote({
  editor,
  onConnect,
}: {
  readonly editor: AgentEditor;
  readonly onConnect: () => void;
}): ReactElement | null {
  const wording = useProjectWording();
  const { nameOf } = useRuntimeLabel();
  const provider = nameOf(editor.draft.harness?.id ?? '');
  if (editor.account.pending)
    return (
      <Text size="small" tone="danger">
        {wording.pending}
      </Text>
    );
  if (!editor.account.missing) return null;
  return (
    <Stack direction="row" gap="small">
      <Text inline size="small" tone="danger">
        {wording.noAccount(provider)}
      </Text>
      <Button onPress={onConnect} variant="secondary">
        {wording.connect}
      </Button>
    </Stack>
  );
}

/**
 * Um agente aberto, já em edição. À esquerda, quem ele é (o rosto, que troca o ícone e a cor, o nome,
 * a descrição) e o prompt numa caixa como a de um chat, com a linha de como ele roda embaixo (o
 * modelo com a conta, o esforço, as permissões, a regra de cada ferramenta). Numa coluna larga à
 * direita (embaixo, numa janela estreita), os servidores MCP, os evals e, num projeto, os gatilhos.
 * Um salvar só, no cabeçalho, grava tudo, a conta da pessoa junto.
 */
export function AgentWindowComponent(props: AgentWindowProps): ReactElement {
  const wording = useWording();
  const { agent, project, seats } = props;
  const editor = useEditor(agent, project, props.onSave, seats);
  const [rules, setRules] = useState(false);
  const { draft } = editor;
  return (
    <Window
      fill
      header={<Header close={props.close} editor={editor} seed={agent.slug} />}
      moves={props.moves}
    >
      <Workbench
        main={
          <>
            {editor.error !== null && <Text tone="danger">{editor.error}</Text>}
            <IdentityComponent editor={draft} seed={agent.slug} />
            <PromptComponent
              above={rules && <RulesComponent editor={draft} />}
              below={
                <>
                  <AccountNote editor={editor} onConnect={props.onConnect} />
                  {project !== undefined && seats && (
                    <RuntimeComponent agent={agent} mine={seats.mine} />
                  )}
                </>
              }
              controls={
                <RunsComponent
                  accounts={editor.account.accounts}
                  editor={draft}
                  onConnect={props.onConnect}
                  onRules={() => setRules(!rules)}
                />
              }
              onChange={(prompt) => draft.change({ prompt })}
              value={draft.draft.prompt}
            />
          </>
        }
        side={
          <>
            <AccessComponent editor={draft} />
            <EvalsComponent evals={editor.evals} />
            {project !== undefined && (
              <TriggersComponent agent={agent} onOpen={props.onOpen} project={project} />
            )}
          </>
        }
        sideLabel={wording.extras}
      />
    </Window>
  );
}
