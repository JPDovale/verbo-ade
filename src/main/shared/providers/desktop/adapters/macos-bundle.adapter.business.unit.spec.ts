import { describe, expect, test } from 'vitest';
import { MacosBundleAdapter } from './macos-bundle.adapter';

describe('MacosBundleAdapter', () => {
  test('[MACOSB-BUS-U01] the .app bundle already has its place: there is nothing to register', () => {
    expect(new MacosBundleAdapter().register()).toStrictEqual({ ok: true, value: false });
  });
});
