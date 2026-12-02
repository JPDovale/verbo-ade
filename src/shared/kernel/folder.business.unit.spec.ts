import { describe, expect, test } from 'vitest';
import { folderOf } from './folder';

describe('folderOf', () => {
  test('[FOLDER-BUS-U01] without a path (or a blank one), the folder of the agent', () => {
    expect(folderOf('/repos/loja', null)).toBe('/repos/loja');
    expect(folderOf('/repos/loja', '  ')).toBe('/repos/loja');
    expect(folderOf('/repos/loja', 3)).toBe('/repos/loja');
  });

  test('[FOLDER-BUS-U02] an absolute path is itself; a relative one is inside the folder of the agent', () => {
    expect(folderOf('/repos/loja', ' /repos/loja-wt ')).toBe('/repos/loja-wt');
    expect(folderOf('/repos/loja', 'C:\\repos\\loja')).toBe('C:\\repos\\loja');
    expect(folderOf('/repos/loja/', '../loja-wt')).toBe('/repos/loja/../loja-wt');
  });
});
