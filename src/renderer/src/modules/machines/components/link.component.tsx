import type { ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Window } from '../../../design-system/patterns/window.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import type { Field as FieldName, Link } from '../hooks/use-link.hook';
import { useWording } from '../hooks/use-wording.hook';
import { OutcomeComponent } from './outcome.component';

/** Os campos do endereço, na ordem do formulário. */
const FIELDS: readonly FieldName[] = ['name', 'host', 'user', 'port'];

/**
 * O passo do endereço: o pré-requisito numa frase, o nome e onde o `ssh` acha a máquina. Cada campo
 * tem a dica dele embaixo, que vira o aviso quando o que foi digitado não vale; com algum campo fora,
 * não dá para testar.
 */
function Address({ link }: { readonly link: Link }): ReactElement {
  const wording = useWording();
  const ready = link.invalid.length === 0;
  const submit = (): void => {
    if (ready) link.test();
  };
  return (
    <Stack align="stretch" gap="medium">
      <Text size="small" tone="muted">
        {wording.requirement}
      </Text>
      {FIELDS.map((field) => {
        const wrong = link.invalid.includes(field) && link.draft[field].trim() !== '';
        return (
          <Field key={field} title={wording.fields[field]}>
            <TextField
              focused={field === 'name'}
              label={wording.fields[field]}
              onChange={(value) => link.edit(field, value)}
              onSubmit={submit}
              value={link.draft[field]}
            />
            <Text size="small" tone={wrong ? 'danger' : 'faint'}>
              {wrong ? wording.fieldProblems[field] : wording.fieldHints[field]}
            </Text>
          </Field>
        );
      })}
      {link.error !== undefined && (
        <Text size="small" tone="danger">
          {link.error}
        </Text>
      )}
      <Stack direction="row" gap="small">
        <Spacer />
        <Button disabled={!ready} onPress={link.test} variant="primary">
          {wording.test}
        </Button>
      </Stack>
    </Stack>
  );
}

/**
 * Conferindo a chave de uma máquina já ligada, não deu nem para testar: ela saiu da lista, ou o que
 * o processo principal disse; e o botão de tentar de novo.
 */
function Unchecked({ link, gone }: { readonly link: Link; readonly gone: boolean }): ReactElement {
  const wording = useWording();
  const { checking } = link;
  return (
    <Stack align="stretch" gap="small">
      <Text size="small" tone="danger">
        {gone ? wording.checkGone : link.error}
      </Text>
      {checking !== undefined && !gone && (
        <Stack direction="row" gap="small">
          <Spacer />
          <Button onPress={() => link.check(checking)} variant="primary">
            {wording.testAgain}
          </Button>
        </Stack>
      )}
    </Stack>
  );
}

/** O passo do fluxo à mostra: o endereço, a espera do teste ou o que ele achou. */
function Step({ link }: { readonly link: Link }): ReactElement | null {
  const wording = useWording();
  const { flow } = link;
  if (flow.step === 'address') return <Address link={link} />;
  if (flow.step === 'testing')
    return (
      <Stack direction="row" gap="small">
        <Icon name="loading" size="small" tone="accent" />
        <Text size="small" tone="muted">
          {wording.testing(link.address)}
        </Text>
      </Stack>
    );
  if (flow.step === 'tested')
    return <OutcomeComponent busy={flow.busy} link={link} probe={flow.probe} />;
  if (flow.step === 'failed') return <Unchecked gone={flow.gone} link={link} />;
  return null;
}

/**
 * Ligar uma máquina remota, numa janela própria aberta ao lado da lista, em passos curtos: o
 * endereço, o teste pelo `ssh` e, pelo que ele achou, o próximo passo (conferir a chave, pôr a sua
 * chave lá, instalar ou subir o servidor) até adicionar. A mesma janela confere a chave de uma
 * máquina já ligada: aí o título diz de qual, e o fluxo começa no teste do endereço dela. Fechada,
 * nada aparece.
 */
export function LinkComponent({ link }: { readonly link: Link }): ReactElement | null {
  const text = useText();
  const wording = useWording();
  if (link.flow.step === 'closed') return null;
  return (
    <Window
      header={
        <>
          <Icon name="machines" size="small" tone="faint" />
          <Text inline>
            {link.checking === undefined
              ? wording.linkTitle
              : wording.checkTitle(link.checking.name)}
          </Text>
          <Spacer />
          <IconButton icon="close" label={text.close} onPress={link.close} shape="tiny" />
        </>
      }
    >
      <Step key={link.flow.step} link={link} />
    </Window>
  );
}
