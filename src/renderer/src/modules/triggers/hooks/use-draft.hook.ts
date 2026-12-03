import { useEffect, useState } from 'react';
import type { Trigger, TriggerFile } from '../../../../../shared/schemas/trigger.schema';

/** Como o horário é escolhido: um dos de sempre, ou a expressão escrita à mão. */
export type Mode = 'hourly' | 'daily' | 'weekdays' | 'weekly' | 'custom';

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
}

/** A prévia dos próximos horários: os instantes (ISO 8601) ou o problema da expressão. */
type Preview =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly next: readonly string[] }
  | { readonly status: 'failed'; readonly message: string };

export interface TriggerDraft {
  readonly draft: Draft;
  readonly change: (patch: Partial<Draft>) => void;
  /** A expressão cron do rascunho (vazia com uma hora que não se lê). */
  readonly cron: string;
  readonly preview: Preview;
  /** O arquivo do gatilho, quando o rascunho fecha (nome, agente e horário que se lê). */
  readonly file: TriggerFile | null;
}

const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** A expressão do rascunho, pelo modo. */
function cronOf(draft: Draft): string {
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

/** O rascunho de um gatilho que já existe: o modo pelo jeito da expressão (senão, à mão). */
function fromTrigger(trigger: Trigger): Draft {
  const base = { name: trigger.name, agent: trigger.agent, timezone: trigger.timezone };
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

/**
 * O rascunho do formulário de um gatilho: o de um que já existe, ou um novo do agente dado, todo dia
 * às 9h no fuso desta máquina. A prévia dos próximos horários é pedida ao servidor a cada mudança
 * da expressão ou do fuso.
 */
export function useDraft(trigger: Trigger | undefined, agent: string): TriggerDraft {
  const [draft, setDraft] = useState<Draft>(() =>
    trigger
      ? fromTrigger(trigger)
      : {
          name: '',
          agent,
          mode: 'daily',
          time: '09:00',
          weekday: 1,
          custom: '0 9 * * *',
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
  );
  const cron = cronOf(draft);
  const { timezone } = draft;
  // A resposta vale para a expressão e o fuso que a pediram; mudou um deles, a prévia carrega de novo.
  const asked = `${timezone} ${cron}`;
  const [answered, setAnswered] = useState<{ readonly asked: string; readonly preview: Preview }>();
  useEffect(() => {
    let current = true;
    void window.verbo.triggers.preview({ cron, timezone }).then((previewed) => {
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
  }, [cron, timezone]);
  const preview: Preview = answered?.asked === asked ? answered.preview : { status: 'loading' };
  const name = draft.name.trim();
  const complete = name !== '' && draft.agent !== '' && preview.status === 'ready';
  return {
    draft,
    change: (patch) => setDraft((before) => ({ ...before, ...patch })),
    cron,
    preview,
    file: complete ? { name, agent: draft.agent, cron, timezone } : null,
  };
}
