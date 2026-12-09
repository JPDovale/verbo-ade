import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import notes from '../../../../../../CHANGELOG.md?raw';
import manifest from '../../../../../../package.json?raw';
import { z } from 'zod';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { changelog } from '../../../../../shared/kernel/changelog';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useChangelog } from './use-changelog.hook';

afterEach(cleanup);

const IDLE = { status: 'idle', current: '0.0.2', version: null, progress: null, detail: null };

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): string[] {
  const calls: string[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel) => {
      calls.push(channel);
      return Promise.resolve(answers[channel]);
    },
    new Bus().subscribe,
  );
  return calls;
}

describe('useChangelog', () => {
  test('[USECHA-BUS-U01] the releases are the CHANGELOG.md of the app, and the running version comes from the update state', async () => {
    const calls = mainAnswering({ 'updates:state': ok(IDLE) });
    const { result } = renderHook(() => useChangelog());
    expect(result.current.releases).toStrictEqual(changelog(notes));
    await waitFor(() => expect(result.current.current).toBe('0.0.2'));
    expect(calls).toStrictEqual(['updates:state']);
  });

  test('[USECHA-BUS-U02] a failed read leaves no running version', async () => {
    const calls = mainAnswering({ 'updates:state': fail({ code: 'x', message: 'caiu' }) });
    const { result } = renderHook(() => useChangelog());
    await waitFor(() => expect(calls).toStrictEqual(['updates:state']));
    expect(result.current.current).toBe(null);
  });

  test('[USECHA-BUS-U03] the newest release of the CHANGELOG.md is the version of the app, with a date', () => {
    const [newest] = changelog(notes);
    expect(newest?.version).toBe(
      z.object({ version: z.string() }).parse(JSON.parse(manifest)).version,
    );
    expect(typeof newest?.date).toBe('string');
    expect(newest?.notes).not.toBe('');
  });
});
