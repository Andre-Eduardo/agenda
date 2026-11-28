# Livro-caixa da clínica

O livro-caixa registra o dinheiro que entra e sai das contas da clínica. Ele
segue o desenho do plano do módulo financeiro: a obrigação fica separada do
dinheiro que se move para cumpri-la.

## Modelo

| Tabela | Papel |
| --- | --- |
| `financial_account` | Para onde o dinheiro vai: caixa, banco, maquininha, carteira digital. Cada clínica tem uma conta padrão por tipo. |
| `financial_entry` | A obrigação. Na fase 1 existe uma por pagamento de consulta (`origin_type = APPOINTMENT`). |
| `account_movement` | Movimento append-only: `IN` ou `OUT`, sempre com valor positivo em centavos. |

- **Recebido** = soma das entradas menos soma das saídas do lançamento.
- O lançamento está **quitado** quando o recebido alcança o valor.
- **Estorno** nunca apaga um movimento: cria uma saída `REFUND` com
  `reverses_movement_id` apontando para a entrada estornada, na mesma conta
  e forma. O motivo é obrigatório.
- Valores novos ficam em **centavos inteiros**. O `amount_brl` (Float) do
  `appointment_payment` é mantido e espelha o lançamento; a migração dele para
  centavos fica para um PR seguinte.

## Formas de pagamento

Só formas que movem dinheiro passam pelo livro-caixa:

| Forma | Conta padrão |
| --- | --- |
| `CASH` | Caixa (`CASH_DRAWER`) |
| `PIX`, `BANK_TRANSFER` | Conta bancária (`BANK`) |
| `CREDIT_CARD`, `DEBIT_CARD` | Maquininha (`CARD_MACHINE`) |

Convênio, pacote, assinatura e cortesia continuam fora do livro-caixa (guia,
crédito ou cota). Quando o recebimento usa mais de uma forma, o pagamento da
consulta passa a mostrar `MIXED` ("Pagamento dividido"). `MIXED` nunca é
aceito como entrada da API: as partes trazem a forma real.

O status do pagamento de uma forma do livro-caixa é derivado do lançamento:
`PAID` quando quitado, `PENDING` caso contrário, `REFUNDED` após o estorno.
Mudar para `PENDING` ou `EXEMPT` com dinheiro recebido é recusado
(`financial_entry.has_receipts`): é preciso estornar antes.

## Contas padrão

As três contas padrão (Caixa, Conta bancária, Maquininha) são criadas pela
migration para cada clínica existente e, de forma preguiçosa, na primeira
listagem ou no primeiro recebimento de uma clínica nova.

O índice único parcial `financial_account_default_per_type_key`
(`clinic_id, type` com `is_default AND deleted_at IS NULL`) não é
representável no `schema.prisma`. Um `prisma migrate dev` futuro pode propor
removê-lo: retire essa linha da migration gerada.

## Backfill

A migration `20261128010000_financial_ledger` cria um lançamento para cada
pagamento direto existente (valor arredondado para centavos, competência na
data da consulta), uma entrada para pagamentos `PAID` (ou `REFUNDED` com
`paid_at`) na conta padrão da forma e uma saída `REFUND` com o motivo
"Estorno anterior ao livro-caixa" para os reembolsados.

## API

| Endpoint | Permissão |
| --- | --- |
| `POST /appointments/{id}/payment` com `parts[]` | `appointment-payment:register` |
| `GET /appointments/{id}/payment/ledger` | `appointment-payment:view` |
| `POST /appointments/{id}/payment/receipts` | `appointment-payment:register` |
| `POST /appointments/{id}/payment/refund` | `appointment-payment:refund` |
| `GET /financial-accounts`, `GET /financial-accounts/{id}/statement` | `financial-account:view` |
| `POST /financial-accounts`, `PATCH /financial-accounts/{id}` | `financial-account:manage` |

A conta padrão não pode ser desativada. Uma conta inativa não recebe.

## Telas

- **Agenda → Pagamento**: "Dividir em mais de uma forma" no registro, lista de
  movimentos, "Receber restante" e "Estornar" (com motivo).
- **Financeiro → Contas**: saldos, extrato por período, criar, renomear e
  desativar contas.

## Caixa do balcão (fase 2)

Módulo operacional `CASHIER`, ligado por `clinic.cashierEnabled` (Configurações → Geral).
Com o caixa ligado, todo recebimento no balcão exige um caixa aberto do operador; num
pagamento (conta a pagar), só a parte em dinheiro exige caixa. Baixas automáticas
(guia de convênio, renovação de assinatura) passam `counter: false` e não usam caixa.

- Abrir com fundo de troco (`OPENING_FLOAT`), reforço (`REINFORCEMENT`), sangria
  (`WITHDRAWAL`, opcionalmente transferida para outra conta) e fechamento com o valor
  contado por forma. Diferença no dinheiro deixa o caixa `DIVERGENT`.
- Conferência (`cashier:reconcile`) marca o caixa fechado como `RECONCILED`.
- Um caixa de outro dia continua aberto e aparece como "de outro dia" (`stale`).
- Permissões: `cashier:view`, `cashier:operate`, `cashier:reconcile`. Secretária tem
  view e operate.

## Contas a pagar, categorias e fluxo de caixa (fase 3)

- `FinancialEntry.direction`: `RECEIVABLE` ou `PAYABLE`. Lançamentos manuais têm origem
  `EXPENSE` ou `OTHER_INCOME`; só eles podem ser editados ou cancelados, e só sem baixa.
- Série: `INSTALLMENTS` divide o total (os centavos que sobram vão na primeira parcela)
  e `MONTHLY` repete o mesmo valor; o vencimento avança por mês, preso ao fim do mês.
- Situação calculada: `OPEN`, `PARTIAL`, `SETTLED`, `OVERDUE` (vencido e em aberto),
  `CANCELED`.
- Categorias (`financial_category`): as do sistema são criadas na primeira listagem e
  não podem ser renomeadas nem desativadas.
- Venda de pacote (origem `PACKAGE_SALE`) e mensalidade de assinatura
  (`PATIENT_SUBSCRIPTION`) viram lançamentos a receber. A renovação abre a mensalidade
  do novo período em nome do dono da clínica.
- Fluxo de caixa (`GET /cash-flow`, `financial-report:view`): realizado conta só
  `PAYMENT`, `REFUND`, `ADJUSTMENT` e `FEE` (fundo, reforço, sangria e transferência são
  internos). Previsto vem dos lançamentos em aberto pelo vencimento (ou competência);
  vencidos antes de hoje somam em "vencido". Recebíveis de cartão aparecem à parte.

### Cartões

- `card_fee_rule`: taxa (%) e prazo (dias) por maquininha (`CARD_MACHINE`), forma e
  número de parcelas. Sem regra, o cartão entra pelo valor cheio.
- Com regra, o recebimento gera um movimento `FEE` (saída, `reverses_movement_id` = o
  pagamento) e um `card_receivable` por parcela, previsto para
  `data + prazo + 30·(n-1)` dias.
- Baixar recebíveis transfere o líquido da maquininha para o banco (`TRANSFER` de saída
  e de entrada). O estorno do pagamento cancela os recebíveis pendentes.

## Repasse e convênio (fase 4)

- Guia paga ou glosa registrada vira recebimento no livro (origem `INSURANCE_CLAIM`,
  categoria "Convênios", conta bancária padrão, sem caixa). Num recurso pago depois, só
  a diferença é recebida.
- Regra de repasse (`payout_rule`): percentual ou valor fixo por atendimento, sobre o
  bruto (`GROSS`) ou o líquido de taxas de cartão (`NET`), por profissional e,
  opcionalmente, por procedimento e convênio. Vale a mais específica.
- Prévia e fechamento por mês (`payout:view`, `payout:manage`). Quem só tem view vê o
  próprio repasse. Fechar cria um lançamento a pagar (origem `PAYOUT`, categoria
  "Repasse a profissionais", vencimento no fim do mês).

Premissas adotadas (padrão de mercado, a validar):

- **Regime de caixa**: conta o dinheiro efetivamente recebido no mês; convênio entra
  pelo valor aprovado (depois da glosa).
- Estorno em mês posterior entra como item negativo no mês do estorno.
- Sessão de pacote ou assinatura conta pro rata (preço do pacote ÷ créditos; preço da
  assinatura ÷ cota mensal).
- Regra de valor fixo é paga na proporção do que foi recebido do atendimento.
- O mês só pode ser fechado depois de terminar; total negativo fica em 0.
- Valores continuam em `Decimal(12,2)` no banco; os cálculos usam centavos inteiros.

## Telas

- **Caixa** (menu, `cashier:view`): abrir, reforço, sangria, fechar e conferir.
- **Financeiro → Contas a pagar e receber**: lançar (parcelado ou mensal, já pago ou
  não), pagar/receber, cancelar e categorias.
- **Financeiro → Fluxo de caixa**, **Cartões** (taxas e recebíveis) e **Repasses**
  (regras, prévia, fechamento e histórico).
- Recebimento no cartão de crédito pede o número de parcelas.

## Próximas fases

Cobrança online (Asaas) e emissão de NFS-e ficaram para depois (registradas no Trello).
O recibo em PDF do atendimento já existe (`GET /appointments/{id}/payment/receipt`).
