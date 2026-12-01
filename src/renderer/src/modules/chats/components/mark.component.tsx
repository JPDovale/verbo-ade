import type { ReactElement } from 'react';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Pulsar } from '../../../design-system/primitives/pulsar.primitive';
import type { Status } from '../hooks/use-status.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * O sinal do estado de uma conversa: um ponto da cor dele, ou a estrela de trabalhando (terminada e
 * vista, ou abandonada, nenhum). O mesmo na barra lateral e na aba do chat.
 */
export function MarkComponent({ status }: { readonly status: Status }): ReactElement | null {
  const wording = useWording();
  if (status === 'working') return <Pulsar label={wording.busy} />;
  if (status === 'approval') return <Dot label={wording.asking} tone="amber" />;
  if (status === 'question') return <Dot label={wording.answering} tone="violet" />;
  if (status === 'unread') return <Dot label={wording.unread} tone="accent" />;
  return null;
}
