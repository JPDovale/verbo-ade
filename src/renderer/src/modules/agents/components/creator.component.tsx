import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { SectionHeader } from '../../../design-system/patterns/section-header.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextArea } from '../../../design-system/primitives/text-area.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useText } from '../../language/hooks/use-text.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';
import { AccessComponent } from './access.component';
import { LookComponent } from './look.component';
import { ModelComponent } from './model.component';
import { PermissionsComponent } from './permissions.component';

export interface CreatorProps {
  readonly editor: DraftEditor;
  /** O primeiro agente: o título convida, e não há para onde cancelar. */
  readonly first: boolean;
  /** Grava o agente: o erro, se não deu (a tela fica e o mostra). */
  readonly onCreate: (agent: Agent) => Promise<AppError | undefined>;
  readonly onCancel: () => void;
  /** Leva às conexões, quando nenhum provedor tem conta. */
  readonly onConnect: () => void;
}

/** O mascote em destaque, flutuando, ao lado do nome (obrigatório, em destaque) e, embaixo e mais discreto, do codinome sorteado, com o botão de sortear outro. */
function Hero({ editor }: { readonly editor: DraftEditor }): ReactElement {
  const text = useText();
  const { draft } = editor;
  return (
    <Stack direction="row" gap="large" wrap>
      <Mascot color={draft.color} floating shape={draft.shape} size="large" />
      <Stack align="stretch" fill gap="tiny">
        <TextField
          focused
          label={text.agentName}
          onChange={(name) => editor.change({ name })}
          size="large"
          value={draft.name}
        />
        <Stack direction="row" gap="tiny">
          <Text inline size="small" tone="faint">
            {draft.codename ? `${text.codename}: ${draft.codename}` : text.noCodename}
          </Text>
          <IconButton
            disabled={draft.codename === ''}
            icon="shuffle"
            label={text.anotherCodename}
            onPress={editor.reroll}
            shape="tiny"
          />
        </Stack>
      </Stack>
    </Stack>
  );
}

/**
 * A criação de um agente, na própria tela (sem diálogo): o mascote com o codinome e o nome, o formato
 * e a cor, o modelo e o esforço, as permissões do provedor, os servidores MCP que ele pode usar, o
 * prompt do que ele faz, e criar (ou cancelar).
 */
export function CreatorComponent({
  editor,
  first,
  onCreate,
  onCancel,
  onConnect,
}: CreatorProps): ReactElement {
  const text = useText();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { agent } = editor;
  const submit = (): void => {
    if (!agent) return;
    setSaving(true);
    void onCreate(agent).then((failure) => {
      setSaving(false);
      setError(failure?.message ?? '');
    });
  };
  return (
    <>
      <SectionHeader title={first ? text.firstAgent : text.newAgent}>
        {text.creatorHint}
      </SectionHeader>
      <Hero editor={editor} />
      <LookComponent editor={editor} />
      <Card>
        <ModelComponent editor={editor} onConnect={onConnect} />
      </Card>
      <PermissionsComponent editor={editor} />
      <AccessComponent editor={editor} />
      <Field title={text.prompt}>
        <TextArea
          label={text.prompt}
          onChange={(prompt) => editor.change({ prompt })}
          placeholder={text.promptHint}
          value={editor.draft.prompt}
        />
      </Field>
      {error !== '' && (
        <Text size="small" tone="danger">
          {error}
        </Text>
      )}
      <Stack direction="row" gap="small">
        <Spacer />
        {!first && <Button onPress={onCancel}>{text.cancel}</Button>}
        <Button disabled={!agent || saving} icon="add" onPress={submit} variant="primary">
          {text.create}
        </Button>
      </Stack>
    </>
  );
}
