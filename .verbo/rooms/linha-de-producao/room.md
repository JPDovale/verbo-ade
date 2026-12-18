---
name: Linha de produção
description: Leva uma tarefa do Verbo ADE do pedido ao pull request.
lead: polaris
members:
  - polaris
  - spica
  - deneb
  - rigel
  - vega
  - altair
links:
  - from: polaris
    to: spica
    kind: call
  - from: polaris
    to: deneb
    kind: call
  - from: polaris
    to: rigel
    kind: call
  - from: polaris
    to: vega
    kind: call
  - from: polaris
    to: altair
    kind: call
---

Levar uma tarefa do Verbo ADE (uma ou mais issues do GitHub, abertas e que nenhum agente pegou) do pedido ao pull request: o Orquestrador confere e pega as issues (`agent: claimed`), passa o trabalho, nesta ordem, à Triagem (entrada), ao Especificador, à Triagem (validação), ao Implementador (cujos evals são a bateria completa do repositório, um gate do `pnpm check` por bateria), ao Revisor de design (só quando muda a tela, conferida no modo web do sandbox) e ao Revisor, e abre o pull request, em rascunho, quando as revisões aprovam e a bateria passa, marcando as issues com `agent: in-review`. Sem issue, a linha não começa.
