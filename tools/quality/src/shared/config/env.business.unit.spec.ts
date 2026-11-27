import { describe, expect, test } from 'vitest';
import { readEnv, specEnv } from './env.js';

describe('readEnv', () => {
  test('[ENV-BUS-U01] VERBO_APPROVED=1 means a person approved the HUMAN findings', () => {
    expect(readEnv({ VERBO_APPROVED: '1' })).toStrictEqual({ approved: true });
  });

  test('[ENV-BUS-U02] without VERBO_APPROVED nothing is approved', () => {
    expect(readEnv({})).toStrictEqual({ approved: false });
  });

  test('[ENV-BUS-U03] any value other than 1 does not approve', () => {
    expect(readEnv({ VERBO_APPROVED: 'true' })).toStrictEqual({ approved: false });
    expect(readEnv({ VERBO_APPROVED: '0' })).toStrictEqual({ approved: false });
    expect(readEnv({ VERBO_APPROVED: '' })).toStrictEqual({ approved: false });
  });

  test('[ENV-BUS-U04] other variables are ignored', () => {
    expect(readEnv({ APPROVED: '1', VERBO: '1' })).toStrictEqual({ approved: false });
  });
});

describe('specEnv', () => {
  test('[ENV-BUS-U05] the specs get everything but the git variables of a hook and the approval', () => {
    expect(
      specEnv({
        GIT_INDEX_FILE: '/real/.git/index',
        GIT_DIR: '/real/.git',
        VERBO_APPROVED: '1',
        VERBO_APPROVED_BY: 'x',
        MY_GIT_THING: 'a',
        HOME: '/home/x',
      }),
    ).toStrictEqual({ VERBO_APPROVED_BY: 'x', MY_GIT_THING: 'a', HOME: '/home/x' });
  });
});
