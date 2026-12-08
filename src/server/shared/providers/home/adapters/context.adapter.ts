import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { remoteKey } from '../../../../../shared/kernel/remote';
import {
  manifestStored,
  openedFileStored,
  type OpenedFile,
} from '../../../../../shared/schemas/project.schema';
import { sandboxesFileStored } from '../../../../../shared/schemas/sandbox.schema';
import { HomeProvider } from '../home.provider';

/** Na pasta privada: os projetos abertos e onde cada repositório está clonado nesta máquina. */
const OPENED = 'projects.yaml';

/** Na pasta privada: os sandboxes, cada um com o projeto de onde saiu. */
const SANDBOXES = 'sandboxes.yaml';

/** O YAML do arquivo; nada, se ele não existe ou não se lê. */
function dataOf(path: string): unknown {
  try {
    return parse(readFileSync(path, 'utf8'));
  } catch {
    return undefined;
  }
}

/**
 * A casa de um projeto pelos arquivos desta máquina: o clone de uma das pastas de um projeto aberto
 * (pelo `origin` dela, no `clones` do `projects.yaml`) mora no principal que o lista, mesmo que ele
 * também esteja aberto; o resto é a própria casa. Um sandbox de uma dessas pastas mora no mesmo principal que ela (o de um
 * projeto aberto continua com a `.verbo` da própria branch). Um arquivo que não se lê, ou que não
 * vale, deixa o projeto na própria casa: quem lê a estrutura dele acha o que houver lá.
 */
export class ContextAdapter extends HomeProvider {
  /** `secret`: a pasta privada, onde ficam o `projects.yaml` e o `sandboxes.yaml`. */
  constructor(private readonly secret: string) {
    super();
  }

  override home(project: string): Result<string, AppError> {
    const opened = this.opened();
    // Um principal (que lista pastas) é a própria casa; uma pasta listada por um principal aberto
    // mora nele, mesmo aberta como projeto também (para mexer no sandbox ou na base dela).
    if (opened === null || this.folders(project).length > 0) return ok(project);
    const member = this.primaryOf(opened, project);
    if (member !== undefined) return ok(member);
    const source = this.sourceOf(project);
    return ok((source === undefined ? undefined : this.primaryOf(opened, source)) ?? project);
  }

  /** O projeto aberto que lista, entre as pastas do contexto dele, o clone nessa pasta. */
  private primaryOf(opened: OpenedFile, folder: string): string | undefined {
    const clones = opened.clones ?? {};
    return opened.projects.find(
      (primary) =>
        primary !== folder &&
        this.folders(primary).some((remote) => clones[remoteKey(remote)] === folder),
    );
  }

  /** O projeto de onde saiu o sandbox nessa pasta, se ela é um. */
  private sourceOf(path: string): string | undefined {
    const file = sandboxesFileStored.safeParse(dataOf(join(this.secret, SANDBOXES)));
    return file.success
      ? file.data.sandboxes.find((sandbox) => sandbox.path === path)?.project
      : undefined;
  }

  private opened(): OpenedFile | null {
    const file = openedFileStored.safeParse(dataOf(join(this.secret, OPENED)));
    return file.success ? file.data : null;
  }

  /** Os `origin` das pastas do contexto de um projeto aberto (nenhum, sem `verbo.yaml` que valha). */
  private folders(primary: string): readonly string[] {
    const manifest = manifestStored.safeParse(dataOf(join(primary, '.verbo', 'verbo.yaml')));
    return manifest.success ? (manifest.data.folders ?? []).map((folder) => folder.remote) : [];
  }
}
