import type { AppError } from './error';
import { fail, ok, type Result } from './result';
import { describeIssues as describe } from './issues';
import type { Handler } from './handler';
import { tolerate } from './tolerant';

/**
 * Uma chamada do IPC: valida a entrada com o schema do contrato, chama o handler e confere a saída
 * contra o contrato. Nada chega ao handler sem passar pelo schema. Com `reading` (quem repassa a
 * resposta de outra ponta, que pode ser mais nova), a saída tolera campos que o contrato não conhece.
 */
export async function dispatch(
  handler: Handler,
  raw: unknown,
  reading = false,
): Promise<Result<unknown, AppError>> {
  const input = handler.contract.input.safeParse(raw);
  if (!input.success) return fail({ code: 'invalid-input', message: describe(input.error) });
  const result = await handler.handle(input.data);
  if (!result.ok) return result;
  const output = reading
    ? tolerate(handler.contract.output, result.value)
    : handler.contract.output.safeParse(result.value);
  if (!output.success) return fail({ code: 'invalid-output', message: describe(output.error) });
  return ok(output.data);
}
