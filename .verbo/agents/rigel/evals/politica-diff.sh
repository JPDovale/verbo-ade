#!/usr/bin/env bash
set -euo pipefail

# A política de diff do Verbo ADE (o gate `diff` do `pnpm check`, em tools/quality): o que a branch muda
# desde que saiu da base. Achados FIX reprovam sempre; achados HUMAN (configs dos gates, tools/quality/src,
# .github/, dependência nova, alvo ou caso perdido nas definições e na baseline) só uma pessoa aprova.
#
# Roda a versão da política que está na base, para uma branch não conseguir afrouxar a própria checagem
# (mudar tools/quality/src já é um achado HUMAN, mas só para a política que ainda o aponta): o
# tools/quality de origin/<base> é compilado numa pasta temporária, com as dependências desta cópia. Se a
# base ainda não tem a política, usa a da branch. A base vem do Verbo ADE, em VERBO_BASE; a comparação é
# com o ponto em que a branch saiu dela (o merge-base), para o que a base ganhou depois não aparecer.
#
# O gate só conhece VERBO_APPROVED=1, que aprovaria tudo de uma vez: não é usado aqui. As aprovações que
# a pessoa deu na branch vêm do Verbo ADE em VERBO_APPROVALS: o caminho de um JSON com os itens aprovados
# ("items") e cada aprovação ("approvals": quem, quando, em qual chat). Cada achado vira um item
# "<caminho> [<regra>] <mensagem>" (sem o número da linha), e um HUMAN igual a um item aprovado não
# reprova: aparece à parte, em "Aprovado pela pessoa". Um item novo, ou diferente, continua reprovando.
# Sem a variável, nada está aprovado.
base="${VERBO_BASE:?o Verbo ADE não passou a base (VERBO_BASE)}"
root="$(git rev-parse --show-toplevel)"
cd "${root}"
from="$(git merge-base "origin/${base}" HEAD)"
pasta="$(mktemp -d)"
trap 'rm -rf "${pasta}"' EXIT

if git cat-file -e "origin/${base}:tools/quality/src/diff/policy.ts" 2>/dev/null; then
  git archive "origin/${base}" tools/quality/src tools/quality/package.json tools/quality/tsconfig.json \
    tsconfig.base.json | tar -x -C "${pasta}"
  ln -s "${root}/tools/quality/node_modules" "${pasta}/tools/quality/node_modules"
  if ! "${root}/tools/quality/node_modules/.bin/tsc" -b "${pasta}/tools/quality" >"${pasta}/tsc.txt" 2>&1; then
    cat "${pasta}/tsc.txt"
    echo "verbo · a política de diff de origin/${base} não compilou"
    exit 1
  fi
  cli="${pasta}/tools/quality/dist/entries/cli.js"
  echo "verbo · política de diff de origin/${base}, desde ${from:0:12}"
else
  pnpm -s quality:build
  cli="${root}/tools/quality/dist/entries/cli.js"
  echo "verbo · política de diff da branch (origin/${base} ainda não tem), desde ${from:0:12}"
fi

code=0
env -u VERBO_APPROVED node "${cli}" check diff --base "${from}" >"${pasta}/saida.txt" 2>&1 || code=$?

node - "${pasta}/saida.txt" "${VERBO_APPROVALS:-}" "${code}" <<'NODE'
const { readFileSync } = require('node:fs');
const [output, approvalsFile, codeText] = process.argv.slice(2);
const code = Number(codeText);
const text = readFileSync(output, 'utf8');
const lines = text.split('\n');

// Um achado na saída do gate: "    <regra>  <caminho>[:<linha>]", a mensagem e "      → <dica>".
const HEAD = /^ {4}(diff-(?:fix|human)) {2}(.+?)(?::\d+)?$/;
const findings = [];
lines.forEach((line, index) => {
  const match = HEAD.exec(line);
  if (match === null) return;
  const message = (lines[index + 1] ?? '').trim();
  const hint = (lines[index + 2] ?? '').trim().replace(/^→ /, '');
  findings.push({ rule: match[1], item: `${match[2]} [${match[1]}] ${message}`, hint });
});

// Nenhum achado: nada a apontar, ou o gate quebrou. A saída passa como veio, com o código dela.
if (findings.length === 0) {
  process.stdout.write(text);
  process.exit(code);
}

const keyOf = (item) => {
  const match = /^(.+?)(?::\d+)? \[([^\]]+)\] (.*)$/.exec(item.trim());
  return match ? `${match[1]} [${match[2]}] ${match[3]}` : item.trim();
};
const approvedBy = new Map();
if (approvalsFile !== '') {
  let view;
  try {
    view = JSON.parse(readFileSync(approvalsFile, 'utf8'));
  } catch (error) {
    process.stdout.write(text);
    console.log(`\nverbo · as aprovações (${approvalsFile}) não foram lidas: ${error.message}`);
    process.exit(1);
  }
  for (const approval of view.approvals ?? [])
    for (const item of approval.items ?? [])
      if (!approvedBy.has(keyOf(item)))
        approvedBy.set(keyOf(item), `${approval.by}, ${approval.at}, chat ${approval.chat}`);
  for (const item of view.items ?? [])
    if (!approvedBy.has(keyOf(item))) approvedBy.set(keyOf(item), 'aprovado');
}

const unique = (list) => [...new Set(list)];
const fix = unique(findings.filter((one) => one.rule === 'diff-fix').map((one) => `  - ${one.item}\n    → ${one.hint}`));
const human = findings.filter((one) => one.rule === 'diff-human');
const pending = unique(human.filter((one) => !approvedBy.has(one.item)).map((one) => `  - ${one.item}`));
const approved = unique(
  human.filter((one) => approvedBy.has(one.item)).map((one) => `  - ${one.item} (${approvedBy.get(one.item)})`),
);

const out = [];
if (fix.length > 0) out.push('Corrija na branch (FIX: nunca passa):', ...fix, '');
if (pending.length > 0)
  out.push(
    'Precisa de uma pessoa (HUMAN: peça a aprovação com estes itens, exatamente como estão):',
    ...pending,
    '',
  );
if (approved.length > 0)
  out.push('Aprovado pela pessoa (não reprova; vale só para estes itens, exatamente como estão):', ...approved, '');
console.log(out.join('\n'));
if (fix.length > 0 || pending.length > 0) process.exit(1);
console.log('Nada a corrigir e nada que precise de uma pessoa além do que ela já aprovou.');
NODE
