import type { ReactElement } from 'react';
import { Fact } from '../../../design-system/patterns/fact.pattern';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Proportion } from '../../../design-system/primitives/proportion.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { PullDetails } from '../../../../../shared/schemas/metrics.schema';
import { useFormats } from '../../language/hooks/use-formats.hook';
import type { PullDetailsState } from '../hooks/use-pull-details.hook';
import { useWording } from '../hooks/use-wording.hook';

/** A cor da revisão: aprovada, com mudanças pedidas, só comentada ou sem revisão. */
const REVIEW_TONES = {
  approved: 'positive',
  'changes-requested': 'danger',
  commented: 'info',
  none: 'idle',
} as const;

/** A cor dos checks: algum falhou, algum roda, todos passaram ou não há nenhum. */
function checksTone({ passed, failed, pending }: PullDetails['checks']) {
  if (failed > 0) return 'danger';
  if (pending > 0) return 'amber';
  return passed > 0 ? 'positive' : 'idle';
}

/**
 * O PR como a hospedagem do código o vê agora, no cartão dele: o título, quem abriu e as branches, as linhas
 * adicionadas e removidas (com a barra de uma contra a outra), os arquivos e commits, os checks do
 * último commit, a revisão e os comentários (já lidos: o cartão só abre com eles). Sem conta com
 * acesso, diz por quê.
 */
export function PullDetailsComponent({
  state,
}: {
  readonly state: PullDetailsState;
}): ReactElement {
  const { details: wording } = useWording().metrics;
  const formats = useFormats();
  if (state.status !== 'ready')
    return (
      <Text size="small" tone="faint">
        {state.status === 'loading' ? wording.loading : state.message}
      </Text>
    );
  const { details } = state;
  const { checks } = details;
  const added = wording.added(formats.number(details.additions));
  const removed = wording.removed(formats.number(details.deletions));
  const meta = [
    details.draft ? wording.draft : '',
    details.author === null ? '' : wording.by(details.author),
    `${details.head} → ${details.base}`,
  ].filter(Boolean);
  return (
    <>
      <Stack align="stretch" gap="hair">
        <Text>{details.title}</Text>
        <Text size="small" tone="faint">
          {meta.join(' · ')}
        </Text>
      </Stack>
      <Stack align="stretch" gap="tiny">
        <Stack align="center" direction="row" gap="small">
          <Dot label={added} tone="positive" />
          <Text inline size="small">{`+${formats.number(details.additions)}`}</Text>
          <Dot label={removed} tone="danger" />
          <Text inline size="small">{`−${formats.number(details.deletions)}`}</Text>
          <Spacer />
          <Text inline size="small" tone="faint">
            {`${wording.files(details.changedFiles, formats.number(details.changedFiles))} · ${wording.commits(details.commits, formats.number(details.commits))}`}
          </Text>
        </Stack>
        <Proportion
          label={`${added} · ${removed}`}
          parts={[
            { value: details.additions, tone: 'positive' },
            { value: details.deletions, tone: 'danger' },
          ]}
        />
      </Stack>
      <Stack align="stretch" gap="hair">
        <Fact
          label={wording.checks}
          leading={<Dot label={wording.checks} tone={checksTone(checks)} />}
        >
          {checks.passed + checks.failed + checks.pending === 0
            ? wording.noChecks
            : wording.checksDetail(checks)}
        </Fact>
        <Fact
          label={wording.review}
          leading={<Dot label={wording.review} tone={REVIEW_TONES[details.review]} />}
        >
          {wording.reviews[details.review]}
        </Fact>
        <Fact label={wording.comments}>{formats.number(details.comments)}</Fact>
      </Stack>
    </>
  );
}
