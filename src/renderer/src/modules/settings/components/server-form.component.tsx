import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextArea } from '../../../design-system/primitives/text-area.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import type { McpServer } from '../../../../../shared/schemas/mcp.schema';
import type { McpForm } from '../hooks/use-mcps.hook';
import { useWording, type Wording } from '../hooks/use-wording.hook';

type Change = (patch: Partial<McpForm>) => void;

/** O que falta para o servidor do formulário: o nome e a URL (HTTP) ou o comando (local). */
function incomplete(form: McpForm): boolean {
  const target = form.transport === 'http' ? form.url : form.command;
  return form.name.trim() === '' || target.trim() === '';
}

/** Os campos de um servidor local: a linha de comando e as variáveis de ambiente. */
function StdioFields({
  form,
  change,
  wording,
}: {
  readonly form: McpForm;
  readonly change: Change;
  readonly wording: Wording;
}): ReactElement {
  return (
    <>
      <Field title={wording.command}>
        <TextField
          label={wording.command}
          onChange={(command) => change({ command })}
          value={form.command}
        />
      </Field>
      <Field title={wording.env}>
        <TextArea
          label={wording.env}
          onChange={(env) => change({ env })}
          placeholder={wording.envHint}
          value={form.env}
        />
      </Field>
    </>
  );
}

/** Os campos de um servidor HTTP: a URL e os cabeçalhos. */
function HttpFields({
  form,
  change,
  wording,
}: {
  readonly form: McpForm;
  readonly change: Change;
  readonly wording: Wording;
}): ReactElement {
  return (
    <>
      <Field title={wording.url}>
        <TextField label={wording.url} onChange={(url) => change({ url })} value={form.url} />
      </Field>
      <Field title={wording.headers}>
        <TextArea
          label={wording.headers}
          onChange={(headers) => change({ headers })}
          placeholder={wording.headersHint}
          value={form.headers}
        />
      </Field>
    </>
  );
}

/**
 * Um servidor MCP que não está no catálogo: pelo endereço HTTP (o nome, a URL e os cabeçalhos, como
 * o de autorização) ou por um comando local (o nome, a linha de comando e as variáveis de ambiente,
 * que costumam levar o token). Adicionar valida tudo e mostra o que estiver errado; cancelar fecha.
 */
export function ServerFormComponent({
  transport,
  onAdd,
  onClose,
}: {
  readonly transport: McpServer['transport'];
  /** Acrescenta o servidor: o erro, se não deu (o formulário fica e o mostra). */
  readonly onAdd: (form: McpForm) => Promise<AppError | undefined>;
  readonly onClose: () => void;
}): ReactElement {
  const wording = useWording();
  const [form, setForm] = useState<McpForm>({
    name: '',
    transport,
    command: '',
    env: '',
    url: '',
    headers: '',
  });
  const [error, setError] = useState('');
  const change: Change = (patch) => setForm((current) => ({ ...current, ...patch }));
  const submit = (): void => {
    void onAdd(form).then((failure) => {
      setError(failure?.message ?? '');
      if (!failure) onClose();
    });
  };
  return (
    <Card>
      <Row>
        <Stack align="stretch" fill gap="small">
          <Text size="small">{transport === 'http' ? wording.addHttp : wording.addStdio}</Text>
          <Field title={wording.serverName}>
            <TextField
              focused
              label={wording.serverName}
              onChange={(name) => change({ name })}
              value={form.name}
            />
          </Field>
          {transport === 'http' ? (
            <HttpFields change={change} form={form} wording={wording} />
          ) : (
            <StdioFields change={change} form={form} wording={wording} />
          )}
          {error !== '' && (
            <Text size="small" tone="danger">
              {error}
            </Text>
          )}
          <Stack direction="row" gap="small">
            <Spacer />
            <Button onPress={onClose} variant="quiet">
              {wording.cancel}
            </Button>
            <Button disabled={incomplete(form)} icon="add" onPress={submit} variant="primary">
              {wording.add}
            </Button>
          </Stack>
        </Stack>
      </Row>
    </Card>
  );
}
