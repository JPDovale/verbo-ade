import { useState, type ReactElement, type ReactNode } from 'react';
import { Fact } from '../../../design-system/patterns/fact.pattern';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Disclosure } from '../../../design-system/primitives/disclosure.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import {
  Proportion,
  type ProportionPart,
} from '../../../design-system/primitives/proportion.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { ChatContext, ContextPart } from '../../../../../shared/schemas/chat.schema';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * A janela de contexto de um agente da conversa: o chat dele e o uso no fim do último turno (nenhum,
 * enquanto o primeiro turno dele não terminou).
 */
export interface AgentContext {
  readonly chat: string;
  readonly context?: ChatContext | undefined;
}

/** A cor de cada parte, na barra e no ponto da linha dela. */
const TONES = {
  system: 'idle',
  mcp: 'info',
  agents: 'positive',
  memory: 'amber',
  skills: 'accent',
  messages: 'violet',
  buffer: 'track',
} as const satisfies Record<ContextPart, ProportionPart['tone']>;

/** O que sobra da janela fora do que está em uso e da reserva (sem a janela, nada a dizer). */
function freeOf({ used, limit, parts = [] }: ChatContext): number | undefined {
  if (limit === undefined) return undefined;
  const buffer = parts.find(({ part }) => part === 'buffer')?.tokens ?? 0;
  return Math.max(0, limit - used - buffer);
}

/**
 * A barra da janela: as partes em uso da esquerda para a direita (sem partes, o uso inteiro), o livre
 * vazio e a reserva de compactação encostada no fim, como no `/context`.
 */
function barOf(context: ChatContext): ProportionPart[] {
  const parts = context.parts ?? [];
  const filled = parts.filter(({ part }) => part !== 'buffer');
  const reserve = parts.filter(({ part }) => part === 'buffer');
  return [
    ...(filled.length === 0
      ? [{ value: context.used, tone: 'violet' as const }]
      : filled.map(({ part, tokens }) => ({ value: tokens, tone: TONES[part] }))),
    { value: freeOf(context) ?? 0, tone: 'none' },
    ...reserve.map(({ tokens }) => ({ value: tokens, tone: TONES.buffer })),
  ];
}

/**
 * As linhas das partes, cada uma com o ponto da cor dela e os tokens, e o espaço livre no fim; sem
 * partes (lido no meio do turno), só a barra fala.
 */
function Parts({ context }: { readonly context: ChatContext }): ReactElement | null {
  const { contextParts } = useWording();
  const { compact } = useFormats();
  const parts = context.parts ?? [];
  const free = freeOf(context);
  if (parts.length === 0) return null;
  return (
    <Stack align="stretch" gap="hair">
      {parts.map(({ part, tokens }) => (
        <Fact
          key={part}
          label={contextParts[part]}
          leading={<Dot label={contextParts[part]} tone={TONES[part]} />}
        >
          {compact(tokens)}
        </Fact>
      ))}
      {free !== undefined && (
        <Fact label={contextParts.free} leading={<Dot label={contextParts.free} tone="rail" />}>
          {compact(free)}
        </Fact>
      )}
    </Stack>
  );
}

/** O que a janela de um agente mostra aberta: a barra e as partes, ou o aviso de que não chegou. */
function Reading({
  entry,
  shown,
  total,
}: {
  readonly entry: AgentContext;
  readonly shown: string;
  readonly total: string | undefined;
}): ReactElement {
  const wording = useWording();
  if (!entry.context || total === undefined)
    return (
      <Text size="small" tone="faint">
        {wording.contextPending}
      </Text>
    );
  const { limit } = entry.context;
  return (
    <>
      <Proportion
        label={`${shown}: ${total}`}
        parts={barOf(entry.context)}
        {...(limit === undefined ? {} : { max: limit })}
      />
      <Parts context={entry.context} />
    </>
  );
}

/**
 * A janela de um agente, numa linha que se abre: quem é e quanto dela está em uso; aberta, a barra e
 * as partes (sem leitura ainda, o aviso de que ela chega no fim do turno).
 */
function Window({
  entry,
  face,
  name,
  initially,
}: {
  readonly entry: AgentContext;
  readonly face: ReactNode;
  readonly name: string | undefined;
  /** Se começa aberta (a de um chat sozinho); a de cada agente de uma sala começa recolhida. */
  readonly initially: boolean;
}): ReactElement {
  const wording = useWording();
  const { compact } = useFormats();
  const [open, setOpen] = useState(initially);
  const shown = name ?? entry.chat;
  const total =
    entry.context &&
    (entry.context.limit === undefined
      ? wording.contextUsed(compact(entry.context.used))
      : wording.contextUsed(
          compact(entry.context.used),
          compact(entry.context.limit),
          Math.round((entry.context.used / entry.context.limit) * 100),
        ));
  return (
    <Disclosure
      label={shown}
      onToggle={() => setOpen(!open)}
      open={open}
      summary={
        <>
          {face}
          <Text inline size="small">
            {shown}
          </Text>
          <Spacer />
          {total !== undefined && (
            <Text inline size="small" tone="muted">
              {total}
            </Text>
          )}
        </>
      }
    >
      <Reading entry={entry} shown={shown} total={total} />
    </Disclosure>
  );
}

/**
 * A janela de contexto de cada agente da conversa, um depois do outro: o uso no fim do último turno,
 * dividido nas partes. A de um chat sozinho começa aberta; numa sala, cada agente começa recolhido.
 */
export function ContextComponent({
  contexts,
  face,
  nameOf,
}: {
  readonly contexts: readonly AgentContext[];
  readonly face?: ((chat: string) => ReactNode) | undefined;
  readonly nameOf?: ((chat: string) => string | undefined) | undefined;
}): ReactElement | null {
  const { contextWindow } = useWording();
  if (contexts.length === 0) return null;
  return (
    <Field title={contextWindow}>
      <Stack align="stretch" divided gap="small">
        {contexts.map((entry) => (
          <Window
            entry={entry}
            face={face?.(entry.chat)}
            initially={contexts.length === 1}
            key={entry.chat}
            name={nameOf?.(entry.chat)}
          />
        ))}
      </Stack>
    </Field>
  );
}
