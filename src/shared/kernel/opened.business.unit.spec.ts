import { describe, expect, test } from 'vitest';
import { openedPull, showsPull } from './opened';

const PR = 'https://github.com/ana/loja/pull/366';

describe('opened', () => {
  test('[OPENED-BUS-U01] a gh pr create opens the PR printed last; in the shell or in the arguments of a tool', () => {
    const output = `Warning: see https://github.com/ana/loja/pull/12\n${PR}\n`;
    expect(openedPull('cd /copia && gh pr create --title "x" --body-file pr.md', output)).toBe(PR);
    expect(openedPull(JSON.stringify({ args: ['pr', 'create', '--fill'] }), PR)).toBe(PR);
  });

  test('[OPENED-BUS-U02] another command, or a create without an address, opens nothing', () => {
    expect(openedPull('gh pr view 366', PR)).toBe(undefined);
    expect(openedPull('gh pr create --fill', 'aborted')).toBe(undefined);
    expect(openedPull('gh pr create', 'https://gitlab.com/ana/loja/pull/3')).toBe(undefined);
  });

  test('[OPENED-BUS-U03] tells whether an output shows the address of a pull request', () => {
    expect(showsPull(`Creating pull request\n${PR}`)).toBe(true);
    expect(showsPull('https://github.com/ana/loja/issues/3')).toBe(false);
  });

  test('[OPENED-BUS-U04] a command cut short in the history opens the PR when a line of its output is the address alone, as gh pr create prints it', () => {
    const cut = `cd /copia && cat > pr.md <<'EOF'\n## O que muda\n- plano: nome, preço…`;
    expect(openedPull(cut, `${PR}\n`)).toBe(PR);
    expect(openedPull(cut, `Warning: 1 uncommitted change\n${PR}\n`)).toBe(PR);
    expect(openedPull(cut, `${PR}\nShell cwd was reset to /home/ana/loja\n`)).toBe(PR);
    expect(openedPull(cut, `title:\tEstética\nurl:\t${PR}\n`)).toBe(undefined);
    expect(openedPull(cut, `Ver ${PR} depois`)).toBe(undefined);
    expect(openedPull('cat pr.md', `${PR}\n`)).toBe(undefined);
  });
});
