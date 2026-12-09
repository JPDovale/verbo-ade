import { describe, expect, test } from 'vitest';
import { unpacked } from './asar';

describe('unpacked', () => {
  test('[ASAR-BUS-U01] a file inside the asar is looked for beside it, unpacked', () => {
    expect(unpacked('/tmp/.mount_x/resources/app.asar/node_modules/a/claude')).toBe(
      '/tmp/.mount_x/resources/app.asar.unpacked/node_modules/a/claude',
    );
    expect(unpacked('C:\\Verbo\\resources\\app.asar\\node_modules\\a\\claude.exe')).toBe(
      'C:\\Verbo\\resources\\app.asar.unpacked\\node_modules\\a\\claude.exe',
    );
  });

  test('[ASAR-BUS-U02] a file outside the asar keeps its path', () => {
    expect(unpacked('/home/x/verbo/node_modules/a/claude')).toBe(
      '/home/x/verbo/node_modules/a/claude',
    );
    expect(unpacked('/home/x/app.asar.unpacked/a')).toBe('/home/x/app.asar.unpacked/a');
    expect(unpacked('/home/x/my-app.asar/a')).toBe('/home/x/my-app.asar/a');
  });
});
