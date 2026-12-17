import { describe, expect, test } from 'vitest';
import { FixedMock as Clock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { ScriptedMock as BrokenClock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { RecordedMock as Transport } from '../../../shared/providers/transport/mocks/recorded.mock';
import { UpgradeRepository } from './upgrade.repository';

const START = {
  version: '1.3.0',
  phase: 'downloading',
  received: null,
  total: null,
  error: null,
} as const;

describe('UpgradeRepository', () => {
  test('[UPGR0-BUS-U01] starts downloading the version, tells the clients and is ongoing', () => {
    const transport = new Transport();
    const upgrades = new UpgradeRepository(transport, new Clock());
    expect([upgrades.state(), upgrades.ongoing()]).toStrictEqual([null, false]);
    expect(upgrades.start('1.3.0')).toStrictEqual(START);
    expect([upgrades.state(), upgrades.ongoing()]).toStrictEqual([START, true]);
    expect(transport.published).toStrictEqual([{ name: 'host:upgrading', data: START }]);
  });

  test('[UPGR0-BUS-U02] a change of phase is told at once; the progress of the download, at most once a second', () => {
    const transport = new Transport();
    const clock = new Clock('2026-12-17T10:00:00.000Z');
    const upgrades = new UpgradeRepository(transport, clock);
    upgrades.start('1.3.0');
    expect(upgrades.advance(10, 100)).toStrictEqual({ ...START, received: 10, total: 100 });
    clock.set('2026-12-17T10:00:00.900Z');
    upgrades.advance(50, 100);
    clock.set('2026-12-17T10:00:01.000Z');
    upgrades.advance(60, 100);
    upgrades.enter('verifying');
    upgrades.enter('installing');
    expect(upgrades.state()).toStrictEqual({
      ...START,
      phase: 'installing',
      received: 60,
      total: 100,
    });
    expect(transport.published).toStrictEqual([
      { name: 'host:upgrading', data: START },
      { name: 'host:upgrading', data: { ...START, received: 60, total: 100 } },
      {
        name: 'host:upgrading',
        data: { ...START, phase: 'verifying', received: 60, total: 100 },
      },
      {
        name: 'host:upgrading',
        data: { ...START, phase: 'installing', received: 60, total: 100 },
      },
    ]);
  });

  test('[UPGR0-BUS-U03] it ends ready (still ongoing: the restart is missing) or failed, with the reason', () => {
    const transport = new Transport();
    const upgrades = new UpgradeRepository(transport, new Clock());
    upgrades.start('1.3.0');
    expect(upgrades.enter('ready')).toStrictEqual({ ...START, phase: 'ready' });
    expect(upgrades.ongoing()).toBe(true);
    const error = { code: 'install-failed', message: 'cp: sem espaço' } as const;
    expect(upgrades.fail(error)).toStrictEqual({ ...START, phase: 'failed', error });
    expect(upgrades.ongoing()).toBe(false);
    expect(transport.published.at(-1)).toStrictEqual({
      name: 'host:upgrading',
      data: { ...START, phase: 'failed', error },
    });
  });

  test('[UPGR0-BUS-U04] with nothing started, no phase, progress or failure is kept or told', () => {
    const transport = new Transport();
    const upgrades = new UpgradeRepository(transport, new Clock());
    expect([
      upgrades.enter('ready'),
      upgrades.advance(10, null),
      upgrades.fail({ code: 'download-failed', message: 'x' }),
    ]).toStrictEqual([null, null, null]);
    expect([upgrades.state(), transport.published]).toStrictEqual([null, []]);
  });

  test('[UPGR0-BUS-U05] with no clock to read, every progress is told', () => {
    const transport = new Transport();
    const clock = new BrokenClock('2026-12-17T10:00:00.000Z', [], {
      now: { code: 'clock', message: 'sem relógio' },
    });
    const upgrades = new UpgradeRepository(transport, clock);
    upgrades.start('1.3.0');
    upgrades.advance(10, null);
    expect(transport.published).toStrictEqual([
      { name: 'host:upgrading', data: START },
      { name: 'host:upgrading', data: { ...START, received: 10 } },
    ]);
  });
});
