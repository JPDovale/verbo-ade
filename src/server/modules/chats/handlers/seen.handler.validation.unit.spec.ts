import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { TurnsRepository } from '../repositories/turns.repository';
import { SeenService } from '../services/seen.service';
import { SeenHandler } from './seen.handler';

describe('SeenHandler (validation)', () => {
  test('[CHSENH-VAL-U01] refuses an input without the id', async () => {
    expect(
      await dispatch(new SeenHandler(new SeenService(new TurnsRepository())), {}),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Invalid input: expected string, received undefined',
      },
    });
  });
});
