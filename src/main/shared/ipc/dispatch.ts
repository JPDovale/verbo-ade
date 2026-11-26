import type { AppError } from '../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../shared/kernel/result';
import type { Handler } from './handler';

interface Issues {
  readonly issues: readonly { readonly path: readonly PropertyKey[]; readonly message: string }[];
}

function describe(error: Issues): string {
  return error.issues
    .map((issue) => `${issue.path.map(String).join('.') || '(raiz)'}: ${issue.message}`)
    .join('; ');
}

/**
 * Uma chamada do IPC: valida a entrada com o schema do contrato, chama o handler e confere a saída
 * contra o contrato. Nada chega ao handler sem passar pelo schema.
 */
export async function dispatch(handler: Handler, raw: unknown): Promise<Result<unknown, AppError>> {
  const input = handler.contract.input.safeParse(raw);
  if (!input.success) return fail({ code: 'invalid-input', message: describe(input.error) });
  const result = await handler.handle(input.data);
  if (!result.ok) return result;
  const output = handler.contract.output.safeParse(result.value);
  if (!output.success) return fail({ code: 'invalid-output', message: describe(output.error) });
  return ok(output.data);
}
