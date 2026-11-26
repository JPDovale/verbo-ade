/** Os problemas de uma validação (o `error.issues` do zod). */
export interface Issues {
  readonly issues: readonly { readonly path: readonly PropertyKey[]; readonly message: string }[];
}

/** Os problemas numa frase: `caminho: mensagem; …` (a raiz aparece como `(raiz)`). */
export function describeIssues(error: Issues): string {
  return error.issues
    .map((issue) => `${issue.path.map(String).join('.') || '(raiz)'}: ${issue.message}`)
    .join('; ');
}
