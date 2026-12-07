import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Trigger } from '../../../../../shared/schemas/trigger.schema';
import { useDraft } from './use-draft.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com a prévia respondida e cada pedido anotado. */
function previewing(answer: unknown): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answer);
  });
  return calls;
}

const NEXT = ['2026-12-04T12:00:00.000Z', '2026-12-05T12:00:00.000Z'];

const TRIGGER: Trigger = {
  project: '/home/ana/loja',
  slug: 'revisao',
  name: 'Revisão',
  agent: 'vega',
  cron: '30 8 * * 1-5',
  timezone: 'America/Sao_Paulo',
  armed: true,
  next: null,
  running: false,
  runs: [],
};

describe('useDraft (triggers)', () => {
  test('[TGDRFT-BUS-U01] a new one starts every day at 9:00 in the time zone of the machine, with the preview', async () => {
    const calls = previewing(ok({ next: NEXT }));
    const { result } = renderHook(() => useDraft(undefined, 'vega'));
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(result.current.draft).toStrictEqual({
      name: '',
      agent: 'vega',
      mode: 'daily',
      time: '09:00',
      weekday: 1,
      custom: '0 9 * * *',
      timezone: zone,
      reviewers: '',
      bases: '',
    });
    expect(result.current.cron).toBe('0 9 * * *');
    await waitFor(() =>
      expect(result.current.preview).toStrictEqual({ status: 'ready', next: NEXT }),
    );
    expect(calls).toStrictEqual([
      { channel: 'triggers:preview', input: { cron: '0 9 * * *', timezone: zone } },
    ]);
    expect(result.current.file).toBe(null);
  });

  test('[TGDRFT-BUS-U02] with a name and a preview, the draft becomes the file of the trigger', async () => {
    previewing(ok({ next: NEXT }));
    const { result } = renderHook(() => useDraft(undefined, 'vega'));
    act(() => result.current.change({ name: '  Revisão  ', timezone: 'UTC' }));
    await waitFor(() =>
      expect(result.current.file).toStrictEqual({
        name: 'Revisão',
        agent: 'vega',
        cron: '0 9 * * *',
        timezone: 'UTC',
      }),
    );
  });

  test('[TGDRFT-BUS-U03] each mode makes its expression, and a time that does not read makes none', () => {
    previewing(ok({ next: NEXT }));
    const { result } = renderHook(() => useDraft(undefined, 'vega'));
    act(() => result.current.change({ mode: 'hourly' }));
    expect(result.current.cron).toBe('0 * * * *');
    act(() => result.current.change({ mode: 'weekdays', time: '7:05' }));
    expect(result.current.cron).toBe('5 7 * * 1-5');
    act(() => result.current.change({ mode: 'weekly', weekday: 5, time: '18:30' }));
    expect(result.current.cron).toBe('30 18 * * 5');
    act(() => result.current.change({ mode: 'custom', custom: ' */15 * * * * ' }));
    expect(result.current.cron).toBe('*/15 * * * *');
    act(() => result.current.change({ mode: 'daily', time: '25:00' }));
    expect(result.current.cron).toBe('');
  });

  test('[TGDRFT-BUS-U04] a trigger that exists comes back in the mode of its expression', () => {
    previewing(ok({ next: NEXT }));
    const weekdays = renderHook(() => useDraft(TRIGGER, 'outro'));
    expect(weekdays.result.current.draft).toStrictEqual({
      name: 'Revisão',
      agent: 'vega',
      timezone: 'America/Sao_Paulo',
      mode: 'weekdays',
      time: '08:30',
      weekday: 1,
      custom: '30 8 * * 1-5',
      reviewers: '',
      bases: '',
    });
    const weekly = renderHook(() => useDraft({ ...TRIGGER, cron: '0 18 * * 6' }, 'vega'));
    expect(weekly.result.current.draft.mode).toBe('weekly');
    expect(weekly.result.current.draft.weekday).toBe(6);
    const hourly = renderHook(() => useDraft({ ...TRIGGER, cron: '0 * * * *' }, 'vega'));
    expect(hourly.result.current.draft.mode).toBe('hourly');
    const custom = renderHook(() => useDraft({ ...TRIGGER, cron: '@daily' }, 'vega'));
    expect(custom.result.current.draft.mode).toBe('custom');
    expect(custom.result.current.cron).toBe('@daily');
  });

  test('[TGDRFT-BUS-U05] an expression the server does not read is the failed preview, and no file', async () => {
    const refused = {
      code: 'invalid-input',
      message: 'cron: O minuto "61" sai da faixa de 0 a 59.',
    };
    previewing(fail(refused));
    const { result } = renderHook(() => useDraft(undefined, 'vega'));
    act(() => result.current.change({ name: 'Revisão' }));
    await waitFor(() =>
      expect(result.current.preview).toStrictEqual({ status: 'failed', message: refused.message }),
    );
    expect(result.current.file).toBe(null);
  });

  test('[TGDRFT-BUS-U06] the pull requests mode asks no preview and needs a name and at least one account that reviews', () => {
    const calls = previewing(ok({ next: NEXT }));
    const fresh = { mode: 'pulls' as const, name: 'Revisão de PRs' };
    const { result } = renderHook(() => useDraft(undefined, 'vega', fresh));
    expect(result.current.cron).toBe('');
    expect(result.current.file).toBe(null);
    act(() => result.current.change({ reviewers: ' ana,  bot ,' }));
    expect(result.current.file).toStrictEqual({
      name: 'Revisão de PRs',
      agent: 'vega',
      on: 'pull-requests',
      reviewers: ['ana', 'bot'],
    });
    act(() => result.current.change({ name: ' ' }));
    expect(result.current.file).toBe(null);
    expect(calls).toStrictEqual([]);
  });

  test('[TGDRFT-BUS-U07] a pull requests trigger that exists comes back in that mode', () => {
    previewing(ok({ next: NEXT }));
    const pulls: Trigger = {
      project: '/home/ana/loja',
      slug: 'prs',
      name: 'PRs',
      agent: 'vega',
      on: 'pull-requests',
      reviewers: ['ana', 'bot'],
      armed: true,
      next: null,
      running: false,
      runs: [],
    };
    const { result } = renderHook(() => useDraft(pulls, 'vega'));
    expect(result.current.draft.mode).toBe('pulls');
    expect(result.current.draft.reviewers).toBe('ana, bot');
    expect(result.current.file).toStrictEqual({
      name: 'PRs',
      agent: 'vega',
      on: 'pull-requests',
      reviewers: ['ana', 'bot'],
    });
  });
});
