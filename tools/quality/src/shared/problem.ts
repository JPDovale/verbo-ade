/** Um achado de um gate: o código da regra, onde, o que está errado e como corrigir. */
export interface Problem {
  readonly code: string;
  readonly location: string;
  readonly message: string;
  readonly hint: string;
}

export function problem(code: string, location: string, message: string, hint: string): Problem {
  return { code, location, message, hint };
}

/** `arquivo:linha`, ou só o arquivo quando não há linha. */
export function at(file: string, line?: number): string {
  return line === undefined ? file : `${file}:${line}`;
}
