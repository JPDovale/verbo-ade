import { parseArgs } from './args.js';
import {
  check,
  commitMsg,
  format,
  hooks,
  preCommit,
  syncTests,
  test,
  type Write,
} from './commands.js';

const USAGE = `Uso: imago-quality <comando>
  check [gates…] [--mutation off|changed|all] [--base <ref>]
  pre-commit
  test [sync] [--accept-losses] [--mutation off|changed|all] [--base <ref>]
  format
  hooks
  commit-msg <arquivo>`;

/** Despacha o comando; devolve o código de saída. */
export async function main(argv: readonly string[], root: string, write: Write): Promise<number> {
  const [command, ...rest] = argv;
  const args = parseArgs(rest);
  const commands: Readonly<Record<string, () => number | Promise<number>>> = {
    check: () => check(root, args, write),
    'pre-commit': () => preCommit(root, write),
    test: () => (args.positionals[0] === 'sync' ? syncTests(root, write) : test(root, args, write)),
    format: () => format(root, write),
    hooks: () => hooks(root, write),
    'commit-msg': () => commitMsg(args.positionals[0] ?? '', write),
  };
  const run = command === undefined ? undefined : commands[command];
  if (!run) {
    write(USAGE);
    return command === undefined ? 0 : 1;
  }
  try {
    return await run();
  } catch (error) {
    write(`✖ ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}
