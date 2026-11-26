import { describe, expect, test } from 'vitest';
import { readEnv, specEnv } from './env.js';

describe('readEnv', () => {
  test('[ENV-BUS-U01] IMAGO_APPROVED=1 means a person approved the HUMAN findings', () => {
    expect(readEnv({ IMAGO_APPROVED: '1' })).toStrictEqual({ approved: true });
  });

  test('[ENV-BUS-U02] without IMAGO_APPROVED nothing is approved', () => {
    expect(readEnv({})).toStrictEqual({ approved: false });
  });

  test('[ENV-BUS-U03] any value other than 1 does not approve', () => {
    expect(readEnv({ IMAGO_APPROVED: 'true' })).toStrictEqual({ approved: false });
    expect(readEnv({ IMAGO_APPROVED: '0' })).toStrictEqual({ approved: false });
    expect(readEnv({ IMAGO_APPROVED: '' })).toStrictEqual({ approved: false });
  });

  test('[ENV-BUS-U04] other variables are ignored', () => {
    expect(readEnv({ APPROVED: '1', IMAGO: '1' })).toStrictEqual({ approved: false });
  });
});

describe('specEnv', () => {
  test('[ENV-BUS-U05] the specs get everything but the git variables of a hook and the approval', () => {
    expect(
      specEnv({
        GIT_INDEX_FILE: '/real/.git/index',
        GIT_DIR: '/real/.git',
        IMAGO_APPROVED: '1',
        IMAGO_APPROVED_BY: 'x',
        MY_GIT_THING: 'a',
        HOME: '/home/x',
      }),
    ).toStrictEqual({ IMAGO_APPROVED_BY: 'x', MY_GIT_THING: 'a', HOME: '/home/x' });
  });
});
