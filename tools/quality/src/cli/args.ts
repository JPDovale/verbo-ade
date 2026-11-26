/** Os argumentos de um comando: as palavras soltas e as opções `--nome valor` / `--chave`. */
export interface Args {
  readonly positionals: readonly string[];
  readonly options: ReadonlyMap<string, string | true>;
}

const VALUED = new Set(['mutation', 'base']);

function optionValue(name: string, inline: string | undefined, queue: string[]): string | true {
  if (inline !== undefined) return inline;
  return VALUED.has(name) ? (queue.shift() ?? '') : true;
}

export function parseArgs(argv: readonly string[]): Args {
  const positionals: string[] = [];
  const options = new Map<string, string | true>();
  const queue = [...argv];
  while (queue.length > 0) {
    const item = queue.shift() ?? '';
    if (!item.startsWith('--')) {
      positionals.push(item);
      continue;
    }
    const [name = '', inline] = item.slice(2).split('=', 2);
    options.set(name, optionValue(name, inline, queue));
  }
  return { positionals, options };
}

export function stringOption(args: Args, name: string): string | undefined {
  const value = args.options.get(name);
  return typeof value === 'string' && value !== '' ? value : undefined;
}
