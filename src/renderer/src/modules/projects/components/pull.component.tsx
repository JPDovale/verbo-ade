import { useState, type ReactElement } from 'react';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { HoverCard } from '../../../design-system/primitives/hover-card.primitive';
import { Icon, type IconName } from '../../../design-system/primitives/icon.primitive';
import { Link } from '../../../design-system/primitives/link.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import {
  PULL_OBSERVATION_MS,
  type PullVerdict,
  type PullView,
} from '../../../../../shared/schemas/metrics.schema';
import { Fact } from '../../../design-system/patterns/fact.pattern';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { usePullDetails, type PullDetailsState } from '../hooks/use-pull-details.hook';
import { PullDetailsComponent } from './pull-details.component';
import { useVerdicts } from '../hooks/use-verdicts.hook';
import { useWording } from '../hooks/use-wording.hook';

type Pull = Pick<
  PullView,
  'url' | 'verdict' | 'openedByAgent' | 'humanInteractionsBeforeOpen' | 'events'
>;

/** O desenho do PR: aberto (ou ainda sem PR), fechado sem merge; os outros desfechos já mergearam. */
const ICONS: Readonly<Partial<Record<PullVerdict, IconName>>> = {
  open: 'pull',
  'no-pr': 'pull',
  closed: 'closedPull',
};

function iconOf(verdict: PullVerdict): IconName {
  return ICONS[verdict] ?? 'merged';
}

/** O repositório (`dono/nome`) e o número do PR, tirados do link. */
function placeOf(url: string): { readonly repo: string; readonly number: string } {
  const [, , , owner = '', name = '', , number = ''] = url.split('/');
  return { repo: `${owner}/${name}`, number };
}

/**
 * Os detalhes do PR ao passar o mouse: onde ele está e o desfecho; o que a hospedagem diz dele agora
 * (título, linhas, checks, revisão); e o que o Verbo registrou: quem o abriu, quanta intervenção
 * humana precisou e o que aconteceu com ele depois.
 */
function Details({
  pull,
  host,
}: {
  readonly pull: Pull;
  readonly host: PullDetailsState;
}): ReactElement {
  const { metrics } = useWording();
  const verdicts = useVerdicts();
  const { date } = useFormats();
  const { repo, number } = placeOf(pull.url);
  const interactions = pull.humanInteractionsBeforeOpen;
  const merged = pull.events.find(({ kind }) => kind === 'merged');
  const history = pull.events.filter(({ kind }) => kind !== 'observed');
  return (
    <>
      <Stack align="center" direction="row" gap="small">
        <Icon name={iconOf(pull.verdict)} size="small" tone="faint" />
        <Text inline size="small" tone="muted">{`${repo} #${number}`}</Text>
        <Spacer />
        <Dot label={verdicts.label(pull.verdict)} tone={verdicts.tone(pull.verdict)} />
        <Text inline size="small">
          {verdicts.label(pull.verdict)}
        </Text>
      </Stack>
      <PullDetailsComponent state={host} />
      <Stack align="stretch" gap="hair">
        <Text size="small" tone="muted">
          {pull.openedByAgent ? metrics.openedByAgent : metrics.existingPull}
        </Text>
        <Text size="small" tone="muted">
          {metrics.interactions}
        </Text>
        <Text size="small">
          {interactions === undefined
            ? metrics.unmeasured
            : metrics.interactionsDetail(interactions)}
        </Text>
        {pull.verdict === 'observing' && merged && (
          <Text size="small" tone="faint">
            {metrics.observingUntil(date(Date.parse(merged.at) + PULL_OBSERVATION_MS))}
          </Text>
        )}
        {history.map((event) => (
          <Fact key={`${event.kind}:${event.at}`} label={metrics.events[event.kind]}>
            {date(Date.parse(event.at))}
          </Fact>
        ))}
      </Stack>
      <Text size="small" tone="faint">
        {metrics.openHint}
      </Text>
    </>
  );
}

/**
 * Um pull request: na barra lateral, só o ícone (`compact`); na seção lateral, uma linha com o
 * número, o repositório e o estado. Passar o mouse mostra os detalhes (num cartão só, que abre já
 * com o que a hospedagem do código diz); pressionar abre o PR lá.
 */
export function PullComponent({
  pull,
  compact = false,
}: {
  readonly pull: Pull;
  readonly compact?: boolean;
}): ReactElement {
  const { metrics } = useWording();
  const verdicts = useVerdicts();
  const [asks, setAsks] = useState(0);
  const host = usePullDetails(pull.url, asks);
  const { repo, number } = placeOf(pull.url);
  const label = metrics.openPull(number);
  // O cartão abre uma vez só, já com o que a hospedagem diz: a leitura começa quando a pessoa quer vê-lo.
  const card = {
    content: <Details host={host} pull={pull} />,
    ready: host.status !== 'loading',
    onIntent: () => setAsks((before) => before + 1),
    width: 'wide',
  } as const;
  if (compact)
    return (
      <HoverCard {...card}>
        <Link
          hint={false}
          href={pull.url}
          icon={iconOf(pull.verdict)}
          label={label}
          variant="icon"
        />
      </HoverCard>
    );
  return (
    <HoverCard {...card} layout="row">
      <Link hint={false} href={pull.url} icon={iconOf(pull.verdict)} label={label} variant="row">
        <Text inline size="small">{`#${number}`}</Text>
        <Text inline size="small" tone="faint">
          {repo}
        </Text>
        <Spacer />
        <Dot label={verdicts.label(pull.verdict)} tone={verdicts.tone(pull.verdict)} />
        <Text inline size="small" tone="muted">
          {verdicts.label(pull.verdict)}
        </Text>
      </Link>
    </HoverCard>
  );
}
