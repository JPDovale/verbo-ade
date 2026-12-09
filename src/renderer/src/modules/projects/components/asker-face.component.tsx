import type { ReactElement, ReactNode } from 'react';
import { Avatar } from '../../../design-system/primitives/avatar.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';

/** O rosto do chat que pediu uma execução (o de um agente, o de um modelo). */
export type FaceOf = (chat: string) => ReactNode;

export interface AskerFaceProps {
  readonly run: TestRun;
  /** Os agentes, para o rosto de quem pediu. */
  readonly agents: readonly Agent[];
  readonly faceOf?: FaceOf | undefined;
}

/**
 * O rosto de quem pediu uma execução: o da pessoa; o do agente do chat; ou o do chat, quando não é de
 * um agente que se conhece (sem ele, um rosto genérico).
 */
export function AskerFaceComponent({ run, agents, faceOf }: AskerFaceProps): ReactElement {
  if (run.requester === null) return <Icon name="subscription" size="small" tone="faint" />;
  const agent = agents.find((one) => one.slug === run.agent);
  if (agent === undefined)
    return <>{faceOf?.(run.requester) ?? <Icon name="agents" size="small" tone="faint" />}</>;
  return (
    <Avatar
      color={agent.avatar?.color ?? 'yellow'}
      seed={agent.slug}
      icon={agent.avatar?.icon}
      size="small"
    />
  );
}
