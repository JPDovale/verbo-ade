import { describe, expect, test } from 'vitest';
import { WindowsInstalledAdapter } from './windows-installed.adapter';

describe('WindowsInstalledAdapter', () => {
  test('[WINMNT-BUS-U01] the app runs from where it was installed: there is no mount to reap', () => {
    expect(new WindowsInstalledAdapter().reap()).toStrictEqual({ ok: true, value: 0 });
  });
});
