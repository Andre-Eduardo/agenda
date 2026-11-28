Feature: Payables, card fees, insurance claims and payouts
    As the clinic I want expenses, card acquirer fees, insurance payments and professional
    payouts in the same ledger, so that the cash flow shows what really came in and went out.

    Background:
        Given the following users exist:
            | Name      | Username | Email             | Password  |
            | Dr. House | dr_house | house@example.com | H0use.Dr! |
        And I am signed in as "dr_house"
        And a professional "dr_house" exists with specialty "MEDICINA"
        And the clinic member "dr_house" also has the role "OWNER"
        And I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        When I send a "POST" request to "/api/v1/cashiers" with:
            | openingFloatBrl | 50 |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "cashier" id for "shift"
        When I send a "POST" request to "/api/v1/patients" with:
            | name           | Finance Patient                 |
            | documentId     | 555.666.777-88                  |
            | professionalId | ${ref:id:professional:dr_house} |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "patient" id for "finance_patient"
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:finance_patient}        |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house}          |
            | startAt            | ${ref:date:nextYear:10-10T09:00:00.000Z} |
            | endAt              | ${ref:date:nextYear:10-10T10:00:00.000Z} |
            | type               | FIRST_VISIT                              |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "appointment" id for "finance_appt"

    Scenario: An expense in installments is paid in cash from the open cash register
        When I send a "GET" request to "/api/v1/financial-categories"
        Then the request should succeed with a 200 status code
        And the response should contain the JSON:
            """JSON
            [{"name": "Aluguel", "kind": "EXPENSE"}, {"name": "Repasse a profissionais", "kind": "EXPENSE", "isSystem": true}]
            """
        When I send a "POST" request to "/api/v1/financial-entries" with body:
            """JSON
            {
                "direction": "PAYABLE",
                "description": "Cadeira",
                "amountBrl": 100,
                "competencyDate": "${ref:date:nextYear:01-15T12:00:00.000Z}",
                "dueDate": "${ref:date:nextYear:01-15T12:00:00.000Z}",
                "counterparty": "Loja de móveis",
                "series": {"kind": "INSTALLMENTS", "count": 3}
            }
            """
        Then the request should succeed with a 201 status code
        And the response should contain the JSON:
            """JSON
            [
                {"description": "Cadeira (1/3)", "amountBrl": 33.34, "status": "OPEN", "seriesNumber": 1, "seriesCount": 3},
                {"description": "Cadeira (2/3)", "amountBrl": 33.33},
                {"description": "Cadeira (3/3)", "amountBrl": 33.33}
            ]
            """
        When I send a "GET" request to "/api/v1/financial-entries?direction=PAYABLE&openOnly=true"
        Then the request should succeed with a 200 status code
        And the response should contain:
            | totalCount        | 3   |
            | totalRemainingBrl | 100 |
        And I save the response field "data" first item as "financialEntry" id for "first_installment"
        When I send a "POST" request to "/api/v1/financial-entries/${ref:id:financialEntry:first_installment}/settle" with body:
            """JSON
            {"parts": [{"paymentMethod": "CASH", "amountBrl": 33.34}]}
            """
        Then the request should succeed with a 201 status code
        And the response should contain the JSON:
            """JSON
            {"status": "SETTLED", "settledBrl": 33.34, "movements": [{"direction": "OUT", "paymentMethod": "CASH", "cashierId": "${ref:id:cashier:shift}"}]}
            """
        When I send a "GET" request to "/api/v1/cashiers/current"
        Then the response should contain the JSON:
            """JSON
            {"cashier": {"expectedCashBrl": 16.66}}
            """
        When I send a "POST" request to "/api/v1/financial-entries/${ref:id:financialEntry:first_installment}/cancel"
        Then the request should fail with a 409 status code
        And the response should contain:
            | detail | financial_entry.cannot_cancel |

    Scenario: A card payment pays the acquirer fee and is deposited later in the bank
        When I send a "GET" request to "/api/v1/financial-accounts"
        Then I save the default "CARD_MACHINE" account as "machine"
        When I send a "POST" request to "/api/v1/card-fee-rules" with body:
            """JSON
            {"accountId": "${ref:id:financialAccount:machine}", "paymentMethod": "CREDIT_CARD", "installments": 2, "feePercent": 5, "settlementDays": 30}
            """
        Then the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/appointments/${ref:id:appointment:finance_appt}/payment" with body:
            """JSON
            {"paymentMethod": "CREDIT_CARD", "amountBrl": 200, "installments": 2}
            """
        Then the request should succeed with a 201 status code
        When I send a "GET" request to "/api/v1/card-receivables?status=PENDING"
        Then the request should succeed with a 200 status code
        And the response should contain the JSON:
            """JSON
            {
                "totalCount": 2,
                "totalNetBrl": 190,
                "data": [
                    {"installmentNumber": 1, "installmentCount": 2, "grossBrl": 100, "feeBrl": 5, "netBrl": 95},
                    {"installmentNumber": 2, "grossBrl": 100, "netBrl": 95}
                ]
            }
            """
        And I save the response field "data" first item as "cardReceivable" id for "first"
        When I send a "POST" request to "/api/v1/card-receivables/settle" with body:
            """JSON
            {"receivableIds": ["${ref:id:cardReceivable:first}"]}
            """
        Then the request should succeed with a 201 status code
        When I send a "GET" request to "/api/v1/financial-accounts"
        Then the response should contain the JSON:
            """JSON
            [{"type": "CARD_MACHINE", "balanceBrl": 95}, {"type": "BANK", "balanceBrl": 95}]
            """

    Scenario: An insurance claim payment enters the bank and counts in the professional payout
        Given the patient "finance_patient" is enrolled in a new insurance plan "plan" named "Plan insurance" of clinic "dr_house"
        When I send a "POST" request to "/api/v1/appointments/${ref:id:appointment:finance_appt}/payment" with:
            | paymentMethod   | INSURANCE                    |
            | insurancePlanId | ${ref:id:insurancePlan:plan} |
            | amountBrl       | 300                          |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "appointmentPayment" id for "insurance"
        And I save the claim for payment "insurance" as "claim"
        When I send a "PATCH" request to "/api/v1/insurance-claims/${ref:id:insuranceClaim:claim}/submit"
        Then the request should succeed with a 200 status code
        When I send a "PATCH" request to "/api/v1/insurance-claims/${ref:id:insuranceClaim:claim}/glosa" with:
            | reason            | Código divergente |
            | glosaAmountBrl    | 50                |
            | approvedAmountBrl | 250               |
        Then the request should succeed with a 200 status code
        When I send a "GET" request to "/api/v1/financial-entries?originType=INSURANCE_CLAIM"
        Then the response should contain the JSON:
            """JSON
            {"totalCount": 1, "data": [{"amountBrl": 250, "settledBrl": 250, "status": "SETTLED", "categoryName": "Convênios"}]}
            """
        When I send a "POST" request to "/api/v1/payout-rules" with body:
            """JSON
            {"memberId": "${ref:id:clinicMember:dr_house}", "kind": "PERCENT", "percent": 40}
            """
        Then the request should succeed with a 201 status code
        When I send a "GET" request to "/api/v1/payouts/preview?memberId=${ref:id:clinicMember:dr_house}&period=${ref:date:currentMonth}"
        Then the request should succeed with a 200 status code
        And the response should contain the JSON:
            """JSON
            {"totalBrl": 100, "items": [{"baseBrl": 250, "amountBrl": 100, "ruleSummary": "40,00%"}]}
            """
        When I send a "POST" request to "/api/v1/payouts" with body:
            """JSON
            {"memberId": "${ref:id:clinicMember:dr_house}", "period": "${ref:date:currentMonth}"}
            """
        Then the request should fail with a 409 status code
        And the response should contain:
            | detail | payout.period_not_over |

    Scenario: A package sold in cash becomes a received entry in the cash register
        When I send a "POST" request to "/api/v1/package-plans" with:
            | name         | Pacote 5 sessões |
            | totalCredits | 5                |
            | priceBrl     | 500              |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "packagePlan" id for "five"
        When I send a "POST" request to "/api/v1/patients/${ref:id:patient:finance_patient}/packages" with:
            | packagePlanId | ${ref:id:packagePlan:five} |
            | paymentMethod | CASH                       |
        Then the request should succeed with a 201 status code
        When I send a "GET" request to "/api/v1/financial-entries?originType=PACKAGE_SALE"
        Then the response should contain the JSON:
            """JSON
            {"totalCount": 1, "data": [{"description": "Pacote Pacote 5 sessões", "amountBrl": 500, "status": "SETTLED", "counterparty": "Finance Patient"}]}
            """
        When I send a "GET" request to "/api/v1/cash-flow?from=${ref:date:nextYear:01-01T00:00:00.000Z}&to=${ref:date:nextYear:01-31T23:59:59.000Z}"
        Then the request should succeed with a 200 status code
