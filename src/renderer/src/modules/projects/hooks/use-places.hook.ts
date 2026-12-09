import { useSandboxes } from './use-sandboxes.hook';
import { useWording } from './use-wording.hook';

export interface Places {
  /** De onde o código pode sair: o projeto e a cópia de cada sandbox dele. */
  readonly paths: readonly string[];
  /** O nome de um lugar: o projeto, a branch (ou o nome) de um sandbox, a pasta. */
  readonly nameOf: (path: string) => string;
}

/** Os lugares de onde o código de um projeto (a raiz dele) sai para os testes, e o nome de cada um. */
export function usePlaces(project: string): Places {
  const { board } = useWording();
  const own = useSandboxes().of(project);
  return {
    paths: [project, ...own.map((sandbox) => sandbox.path)],
    nameOf: (path) => {
      if (path === project) return board.project;
      const sandbox = own.find((one) => one.path === path);
      const name = sandbox?.branch ?? sandbox?.name;
      return name === undefined
        ? (path.split(/[\\/]/).filter(Boolean).at(-1) ?? path)
        : board.sandbox(name);
    },
  };
}
