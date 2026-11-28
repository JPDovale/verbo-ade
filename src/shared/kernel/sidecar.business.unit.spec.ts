import { describe, expect, test } from 'vitest';
import { sidecarOf } from './sidecar';

describe('sidecarOf', () => {
  test('[SIDECA-BUS-U01] a copy keeps the docker folder beside it', () => {
    expect(sidecarOf({ path: '/sandboxes/loja-t1' })).toBe('/sandboxes/loja-t1.docker');
  });

  test('[SIDECA-BUS-U02] a sandbox in the folder of who called keeps it where the record says', () => {
    expect(sidecarOf({ path: '/repos/loja', sidecar: '/sandboxes/loja-t2.docker' })).toBe(
      '/sandboxes/loja-t2.docker',
    );
  });
});
