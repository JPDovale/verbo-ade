import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { GateProvider, type GateFiles } from '../gate.provider';

/** As palavras de um comando pesado: um script `test:front`, `exec vitest`, `tsc -b`, `lint:check`. */
const HEAVY = [
  'test',
  'tests',
  'vitest',
  'jest',
  'tsc',
  'typecheck',
  'lint',
  'oxlint',
  'eslint',
  'knip',
  'jscpd',
  'playwright',
  'e2e',
  'build',
  'coverage',
].join('|');

/** O código com que o flock diz que a vaga estava ocupada (nenhum comando de teste sai com ele). */
const BUSY = 197;
const KB = 1024;
const GB = KB ** 3;

export interface FlockOptions {
  /** A pasta do portão: `bin/` com o pnpm e o npx, `vagas/` com uma trava por vaga, e o `env.sh`. */
  readonly folder: string;
  /** Quantos comandos pesados rodam ao mesmo tempo na máquina inteira. */
  readonly slots: number;
  /** A memória livre (bytes) para abrir mais uma vaga quando outra já está ocupada. */
  readonly floor: number;
}

/**
 * O portão com as travas do `flock`, que valem entre processos: o `pnpm` e o `npx` de `bin/` atendem
 * as baterias e os agentes (pelo PATH do servidor, ou pelo `env.sh` num shell que o refaz), e todos
 * disputam as mesmas vagas. Uma vaga sem dono volta sozinha: o kernel solta a trava quando o processo
 * que a segura acaba, mesmo morto.
 */
export class FlockAdapter extends GateProvider {
  constructor(private readonly options: FlockOptions) {
    super();
  }

  override install(): Result<GateFiles, AppError> {
    const { folder, slots, floor } = this.options;
    const bin = join(folder, 'bin');
    const locks = join(folder, 'vagas');
    const env = join(folder, 'env.sh');
    const zdotdir = join(folder, 'zsh');
    try {
      mkdirSync(bin, { recursive: true });
      mkdirSync(locks, { recursive: true });
      mkdirSync(zdotdir, { recursive: true });
      for (const name of ['pnpm', 'npx']) {
        writeFileSync(join(bin, name), gateScript(locks, slots, floor));
        chmodSync(join(bin, name), 0o755);
      }
      writeFileSync(env, `export PATH=${quoted(bin)}:"$PATH"\n`);
      for (const [name, last] of ZSH_FILES)
        writeFileSync(join(zdotdir, name), zshFile(name, last ? bin : undefined));
      return ok({ bin, env, zdotdir });
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      return fail({ code: 'gate-install-failed', message: `O portão não foi instalado: ${why}` });
    }
  }
}

/** Os arquivos do zsh, e se o PATH do portão entra no fim dele (os últimos que um shell lê). */
const ZSH_FILES: readonly (readonly [string, boolean])[] = [
  ['.zshenv', false],
  ['.zprofile', false],
  ['.zshrc', true],
  ['.zlogin', true],
];

/**
 * Um arquivo do zsh do portão: lê o mesmo arquivo da pessoa (da pasta que era o `ZDOTDIR` dela, que
 * o servidor guarda em `VERBO_ZDOTDIR`) e, nos últimos, põe o portão na frente do PATH.
 */
function zshFile(name: string, bin: string | undefined): string {
  const own = `"\${VERBO_ZDOTDIR:-$HOME}/${name}"`;
  const path = bin === undefined ? '' : `export PATH=${quoted(bin)}:"$PATH"\n`;
  return `# Gerado pelo Verbo ADE (não edite).\nif [ -r ${own} ]; then . ${own}; fi\n${path}`;
}

/** Um valor entre aspas simples para o shell. */
function quoted(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

/**
 * O `pnpm` (e o `npx`) do portão: acha o de verdade no resto do PATH; um comando leve vai direto, e um
 * pesado espera uma das vagas. Quem roda dentro de uma vaga não passa de novo pelo portão (o PATH dele
 * fica sem a pasta, e `VERBO_PESADO` diz que já tem vaga): um `pnpm -r test` que abre outro pnpm não
 * espera a vaga que ele mesmo segura.
 */
function gateScript(locks: string, slots: number, floor: number): string {
  const pattern = quoted(`(^|[ :/@=])(${HEAVY})([ :]|$)`);
  return `#!/bin/sh
# Gerado pelo Verbo ADE a cada subida (não edite). Um comando pesado (teste, tipos, lint, build) espera
# uma das ${slots} vagas da máquina, as mesmas das baterias e dos agentes; com outra vaga ocupada, só
# entra com ${floor / GB} GB livres. O resto vai direto para o de verdade.
locks=${quoted(locks)}
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
name=$(basename -- "$0")
rest=$(printf '%s' "$PATH" | tr ':' '\\n' | grep -vxF -- "$here" | paste -sd: -)
real=$(PATH=$rest command -v -- "$name")
if [ -z "$real" ]; then echo "verbo: $name não está no PATH" >&2; exit 127; fi
if [ -n "$VERBO_PESADO" ] || ! printf ' %s' "$@" | grep -Eq -- ${pattern}; then
  exec "$real" "$@"
fi
said=
while :; do
  free=0
  i=1
  while [ "$i" -le ${slots} ]; do
    if flock -n "$locks/vaga-$i" true; then free=$((free + 1)); fi
    i=$((i + 1))
  done
  avail=$(awk '/^MemAvailable:/ { print $2 }' /proc/meminfo)
  if [ "$free" -eq ${slots} ] || [ "\${avail:-0}" -ge ${Math.floor(floor / KB)} ]; then
    i=1
    while [ "$i" -le ${slots} ]; do
      VERBO_PESADO=1 PATH=$rest flock -n -o -E ${BUSY} "$locks/vaga-$i" "$real" "$@"
      code=$?
      if [ "$code" -ne ${BUSY} ]; then exit "$code"; fi
      i=$((i + 1))
    done
  fi
  if [ -z "$said" ]; then
    echo "verbo: $name espera a vez dos comandos pesados (${slots} por vez na máquina)" >&2
    said=1
  fi
  sleep 2
done
`;
}
