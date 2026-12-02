import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { InstantMock } from '../../../shared/providers/timer/mocks/instant.mock';
import { ScriptedMock } from '../../../shared/providers/updates/mocks/scripted.mock';
import { WatchService } from './watch.service';

const IDLE = {
  status: 'idle',
  current: '1.0.0',
  version: null,
  progress: null,
  detail: null,
} as const;

describe('WatchService', () => {
  test('[UPWATS-BUS-U01] a round searches a new version and waits half an hour for the next', async () => {
    const updates = new ScriptedMock({ check: ok(IDLE) });
    const timer = new InstantMock();
    expect(await new WatchService(updates, timer).execute()).toStrictEqual({
      ok: true,
      value: IDLE,
    });
    expect(updates.calls).toStrictEqual(['check']);
    expect(timer.sleeps).toStrictEqual([1_800_000]);
  });

  test('[UPWATS-BUS-U02] a version on the way also waits the full interval', async () => {
    const ready = { ...IDLE, status: 'ready', version: '1.1.0' } as const;
    const timer = new InstantMock();
    const round = await new WatchService(new ScriptedMock({ check: ok(ready) }), timer).execute();
    expect(round).toStrictEqual({ ok: true, value: ready });
    expect(timer.sleeps).toStrictEqual([1_800_000]);
  });

  test('[UPWATS-BUS-U03] after a search that failed, the next comes in five minutes', async () => {
    const failed = { ...IDLE, status: 'failed', detail: 'sem rede' } as const;
    const timer = new InstantMock();
    const round = await new WatchService(new ScriptedMock({ check: ok(failed) }), timer).execute();
    expect(round).toStrictEqual({ ok: true, value: failed });
    expect(timer.sleeps).toStrictEqual([300_000]);
  });

  test('[UPWATS-BUS-U04] an updater that fails also retries sooner, and the round says the failure', async () => {
    const broken = fail({ code: 'io-failed', message: 'sem disco' });
    const timer = new InstantMock();
    const round = await new WatchService(new ScriptedMock({ check: broken }), timer).execute();
    expect(round).toStrictEqual({ ok: false, error: { code: 'io-failed', message: 'sem disco' } });
    expect(timer.sleeps).toStrictEqual([300_000]);
  });
});
