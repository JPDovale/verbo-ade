import type { ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import type { IconName } from '../../../design-system/primitives/icon.primitive';
import { Link } from '../../../design-system/primitives/link.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { ChatPull, PullDetails } from '../../../../../shared/schemas/pull.schema';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useWording } from '../hooks/use-wording.hook';

/** O estado do PR como ele aparece: um rascunho aberto é `draft`. */
type Shown = PullDetails['state'] | 'draft';

/** O desenho e a cor de cada estado: aberto, rascunho, mergeado ou fechado sem merge. */
const LOOKS: Readonly<
  Record<
    Shown,
    { readonly icon: IconName; readonly tone: 'positive' | 'idle' | 'violet' | 'danger' }
  >
> = {
  open: { icon: 'pull', tone: 'positive' },
  draft: { icon: 'pull', tone: 'idle' },
  merged: { icon: 'merged', tone: 'violet' },
  closed: { icon: 'closedPull', tone: 'danger' },
};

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

/** O repositório (`dono/nome`) e o número do PR, tirados do link. */
function placeOf(url: string): { readonly repo: string; readonly number: string } {
  const [, , , owner = '', name = '', , number = ''] = url.split('/');
  return { repo: `${owner}/${name}`, number };
}

/** O cartão do PR (sem PR, nenhum). */
export function PullComponent({ pull }: { readonly pull: ChatPull | null }): ReactElement | null {
  return pull === null ? null : <PullCard pull={pull} />;
}

/**
 * O PR da branch do chat como o GitHub o vê agora, compacto na seção lateral: a linha que o abre no
 * navegador (o número, o repositório e o estado), o título com quem abriu e as branches, as linhas
 * adicionadas e removidas com os arquivos, os checks do último commit e a revisão.
 */
function PullCard({ pull }: { readonly pull: ChatPull }): ReactElement {
  const { pull: wording } = useWording();
  const formats = useFormats();
  const { details } = pull;
  const { repo, number } = placeOf(pull.url);
  const shown: Shown = details.state === 'open' && details.draft ? 'draft' : details.state;
  const look = LOOKS[shown];
  const { checks } = details;
  const counted = checks.passed + checks.failed + checks.pending > 0;
  const checksLine = counted ? wording.checksDetail(checks) : wording.noChecks;
  const added = wording.added(formats.number(details.additions));
  const removed = wording.removed(formats.number(details.deletions));
  const meta = [
    details.author === null ? '' : wording.by(details.author),
    `${details.head} → ${details.base}`,
  ].filter(Boolean);
  return (
    <Field title={wording.title}>
      <Link hint href={pull.url} icon={look.icon} label={wording.open(number)} variant="row">
        <Text inline size="small">{`#${number}`}</Text>
        <Text inline size="small" tone="faint">
          {repo}
        </Text>
        <Spacer />
        <Dot label={wording.states[shown]} tone={look.tone} />
        <Text inline size="small" tone="muted">
          {wording.states[shown]}
        </Text>
      </Link>
      <Stack align="stretch" gap="hair">
        <Text size="small">{details.title}</Text>
        <Text size="small" tone="faint">
          {meta.join(' · ')}
        </Text>
      </Stack>
      <Stack align="center" direction="row" gap="small">
        <Dot label={added} tone="positive" />
        <Text inline size="small">{`+${formats.number(details.additions)}`}</Text>
        <Dot label={removed} tone="danger" />
        <Text inline size="small">{`−${formats.number(details.deletions)}`}</Text>
        <Spacer />
        <Text inline size="small" tone="faint">
          {wording.files(details.changedFiles, formats.number(details.changedFiles))}
        </Text>
      </Stack>
      <Stack align="center" direction="row" gap="small">
        <Dot label={`${wording.checks}: ${checksLine}`} tone={checksTone(checks)} />
        <Text inline size="small" tone="muted">
          {checksLine}
        </Text>
      </Stack>
      <Stack align="center" direction="row" gap="small">
        <Dot label={wording.reviews[details.review]} tone={REVIEW_TONES[details.review]} />
        <Text inline size="small" tone="muted">
          {wording.reviews[details.review]}
        </Text>
      </Stack>
    </Field>
  );
}
