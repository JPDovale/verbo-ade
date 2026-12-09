import { describe, expect, test } from 'vitest';
import { MacosBundleAdapter } from './macos-bundle.adapter';

describe('MacosBundleAdapter', () => {
  test('[MACMNT-BUS-U01] the app runs from its bundle: there is no mount to reap', () => {
    expect(new MacosBundleAdapter().reap()).toStrictEqual({ ok: true, value: 0 });
  });
});
