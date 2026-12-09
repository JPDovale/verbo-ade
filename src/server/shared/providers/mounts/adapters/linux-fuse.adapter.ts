import { rmdirSync } from 'node:fs';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { MountsProvider } from '../mounts.provider';

/** A máquina: as montagens dela, como saber se uma responde e como rodar um comando. */
export interface FuseHost {
  /** O tipo das montagens deste AppImage (`fuse.<nome do arquivo>`): as de outros apps ficam. */
  readonly type: string;
  /** O texto de `/proc/self/mountinfo`. */
  readonly mountinfo: () => string;
  /** Se a montagem ainda responde (a morta dá `ENOTCONN`). */
  readonly alive: (path: string) => boolean;
  /** Roda o programa até o fim (lança quando ele falha); a montagem dá um com prazo. */
  readonly run: (file: string, args: readonly string[]) => string;
}

/** Os programas que desmontam uma montagem FUSE do usuário: o do FUSE 2 e, sem ele, o do 3. */
const UNMOUNTERS = ['fusermount', 'fusermount3'] as const;

/** O mountinfo escreve o espaço, a tabulação, a quebra de linha e a barra invertida em octal (`\040`). */
function unescaped(path: string): string {
  return path.replaceAll(/\\([0-7]{3})/g, (_, code: string) =>
    String.fromCodePoint(Number.parseInt(code, 8)),
  );
}

/** O ponto de montagem (o 5º campo) e o tipo (o 1º depois do ` - `) de uma linha do mountinfo. */
function mountOf(line: string): { readonly path: string; readonly type: string } | undefined {
  const [fields, rest] = line.split(' - ');
  const path = fields?.split(' ')[4];
  const type = rest?.split(' ')[0];
  return path === undefined || type === undefined ? undefined : { path: unescaped(path), type };
}

/** Apaga a pasta vazia de uma montagem que saiu; uma que não sai fica para o boot limpar. */
function removeFolder(path: string): void {
  try {
    rmdirSync(path);
  } catch {
    // A pasta fica: o que importa é a montagem morta ter saído.
  }
}

/**
 * As montagens FUSE de um AppImage no Linux, lidas do `/proc/self/mountinfo`. Uma morta sai com
 * `fusermount -u -z` (desmontar sem esperar quem ainda a tenha aberta) e a pasta vazia é apagada.
 */
export class LinuxFuseAdapter extends MountsProvider {
  constructor(private readonly host: FuseHost) {
    super();
  }

  override reap(): Result<number, AppError> {
    try {
      const dead = this.host
        .mountinfo()
        .split('\n')
        .map(mountOf)
        .filter((mount) => mount?.type === this.host.type)
        .map((mount) => mount?.path ?? '')
        .filter((path) => !this.host.alive(path));
      return ok(dead.filter((path) => this.unmount(path)).length);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return fail({ code: 'mounts-failed', message });
    }
  }

  /** Desmonta pelo primeiro programa que conseguir; a pasta que sobra vazia é apagada. */
  private unmount(path: string): boolean {
    const done = UNMOUNTERS.some((tool) => {
      try {
        this.host.run(tool, ['-u', '-z', path]);
        return true;
      } catch {
        return false;
      }
    });
    if (done) removeFolder(path);
    return done;
  }
}
