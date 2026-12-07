import { useEffect, useState } from 'react';
import {
  isScheduled,
  type Trigger,
  type TriggerFile,
} from '../../../../../shared/schemas/trigger.schema';

/**
 * Quando o gatilho dispara: um dos horários de sempre, a expressão escrita à mão, ou a fila dos pull
 * requests abertos (sem horário).
 */
export type Mode = 'hourly' | 'daily' | 'weekdays' | 'weekly' | 'custom' | 'pulls';

/** O rascunho de um gatilho no formulário. */
interface Draft {
  readonly name: string;
  readonly agent: string;
  readonly mode: Mode;
  /** A hora (`09:00`) dos horários de todo dia, dos dias úteis e de toda semana. */
  readonly time: string;
  /** O dia da semana (0 é domingo) do horário de toda semana. */
  readonly weekday: number;
  /** A expressão escrita à mão. */
  readonly custom: string;
  readonly timezone: string;
  /** As contas que revisam a fila dos pull requests (os logins, separados por vírgula). */
  readonly reviewers: string;
  /** As branches de destino que a fila revisa (separadas por vírgula; vazio: todas). */
  readonly bases: string;
}

/** A prévia dos próximos horários: os instantes (ISO 8601) ou o problema da expressão. */
type Preview =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly next: readonly string[] }
  | { readonly status: 'failed'; readonly message: string };

export interface TriggerDraft {
  readonly draft: Draft;
  readonly change: (patch: Partial<Draft>) => void;
  /** A expressão cron do rascunho (vazia com uma hora que não se lê, ou na fila dos pull requests). */
  readonly cron: string;
  readonly preview: Preview;
  /** O arquivo do gatilho, quando o rascunho fecha (nome, agente e horário que se lê, ou a fila). */
  readonly file: TriggerFile | null;
}

const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** A expressão do rascunho, pelo modo. */
function cronOf(draft: Draft): string {
  if (draft.mode === 'pulls') return '';
  if (draft.mode === 'custom') return draft.custom.trim();
  if (draft.mode === 'hourly') return '0 * * * *';
  const time = TIME.exec(draft.time.trim());
  if (!time) return '';
  const at = `${String(Number(time[2]))} ${String(Number(time[1]))}`;
  const days: Readonly<Record<'daily' | 'weekdays' | 'weekly', string>> = {
    daily: '*',
    weekdays: '1-5',
    weekly: String(draft.weekday),
  };
  return `${at} * * ${days[draft.mode]}`;
}

/** O fuso desta máquina, o padrão de um horário novo. */
function localZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** O rascunho de um gatilho da fila dos pull requests: as contas e as branches, sem horário. */
function fromPulls(trigger: Extract<Trigger, { on: 'pull-requests' }>): Draft {
  return {
    name: trigger.name,
    agent: trigger.agent,
    mode: 'pulls',
    time: '09:00',
    weekday: 1,
    custom: '0 9 * * *',
    timezone: localZone(),
    reviewers: trigger.reviewers.join(', '),
    bases: trigger.bases?.join(', ') ?? '',
  };
}

/** O rascunho de um gatilho que já existe: o modo pelo jeito da expressão (senão, à mão). */
function fromTrigger(trigger: Trigger): Draft {
  if (!isScheduled(trigger)) return fromPulls(trigger);
  const named = { name: trigger.name, agent: trigger.agent };
  const base = { ...named, timezone: trigger.timezone, reviewers: '', bases: '' };
  const fallback = { time: '09:00', weekday: 1, custom: trigger.cron };
  if (trigger.cron === '0 * * * *') return { ...base, ...fallback, mode: 'hourly' };
  const timed = /^(\d{1,2}) (\d{1,2}) \* \* (\*|1-5|[0-6])$/.exec(trigger.cron);
  if (!timed) return { ...base, ...fallback, mode: 'custom' };
  const [, minute = '0', hour = '0', days = '*'] = timed;
  const time = `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
  const shaped = { ...base, ...fallback, time };
  if (days === '*') return { ...shaped, mode: 'daily' };
  if (days === '1-5') return { ...shaped, mode: 'weekdays' };
  return { ...shaped, mode: 'weekly', weekday: Number(days) };
}

/** Os nomes (contas ou branches) de um texto separado por vírgulas (ou espaços), sem os vazios. */
function namesOf(text: string): string[] {
  return text.split(/[\s,]+/).filter((login) => login !== '');
}

/**
 * O arquivo do rascunho que fecha: a fila dos pull requests (com ao menos uma conta que revisa e, se
 * o rascunho diz, as branches de destino), ou o horário cuja prévia se lê.
 */
function fileOf(
  draft: Draft,
  preview: Preview,
  schedule: { readonly cron: string; readonly timezone: string },
): TriggerFile | null {
  const name = draft.name.trim();
  if (name === '' || draft.agent === '') return null;
  const named = { name, agent: draft.agent };
  if (draft.mode !== 'pulls') return preview.status === 'ready' ? { ...named, ...schedule } : null;
  const [first, ...others] = namesOf(draft.reviewers);
  if (first === undefined) return null;
  const bases = namesOf(draft.bases);
  return {
    ...named,
    on: 'pull-requests',
    reviewers: [first, ...others],
    ...(bases.length > 0 ? { bases } : {}),
  };
}

/**
 * O rascunho do formulário de um gatilho: o de um que já existe, ou um novo do agente dado, todo dia
 * às 9h no fuso desta máquina (ou no modo e com o nome de `fresh`). A prévia dos próximos horários
 * é pedida ao servidor a cada mudança da expressão ou do fuso.
 */
export function useDraft(
  trigger: Trigger | undefined,
  agent: string,
  fresh: { readonly mode: Mode; readonly name: string } = { mode: 'daily', name: '' },
): TriggerDraft {
  const [draft, setDraft] = useState<Draft>(() =>
    trigger
      ? fromTrigger(trigger)
      : {
          name: fresh.name,
          agent,
          mode: fresh.mode,
          time: '09:00',
          weekday: 1,
          custom: '0 9 * * *',
          timezone: localZone(),
          reviewers: '',
          bases: '',
        },
  );
  const cron = cronOf(draft);
  const { timezone } = draft;
  const watching = draft.mode === 'pulls';
  // A resposta vale para a expressão e o fuso que a pediram; mudou um deles, a prévia carrega de novo.
  const asked = `${timezone} ${cron}`;
  const [answered, setAnswered] = useState<{ readonly asked: string; readonly preview: Preview }>();
  useEffect(() => {
    let current = true;
    // A fila dos pull requests não tem horário para mostrar.
    const asking = watching ? undefined : window.verbo.triggers.preview({ cron, timezone });
    void asking?.then((previewed) => {
      if (!current) return;
      setAnswered({
        asked: `${timezone} ${cron}`,
        preview: previewed.ok
          ? { status: 'ready', next: previewed.value.next }
          : { status: 'failed', message: previewed.error.message },
      });
    });
    return () => {
      current = false;
    };
  }, [cron, timezone, watching]);
  const preview: Preview = answered?.asked === asked ? answered.preview : { status: 'loading' };
  return {
    draft,
    change: (patch) => setDraft((before) => ({ ...before, ...patch })),
    cron,
    preview,
    file: fileOf(draft, preview, { cron, timezone }),
  };
}
