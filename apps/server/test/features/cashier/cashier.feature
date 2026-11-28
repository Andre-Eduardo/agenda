Feature: Cash register shift (POST /cashiers, /cashiers/:id/close, /cashiers/:id/reconcile)
    As the reception I want to open a cash register shift with change, take money in and out
    and close it counting what is in the drawer, so that a manager can check the difference
    against what the system recorded.

    Background:
        Given the following users exist:
            | Name      | Username | Email             | Password   |
            | Dr. House | dr_house | house@example.com | H0use.Dr!  |
            | Cuddy     | recep    | cuddy@example.com | Cuddy.123! |
        And I am signed in as "dr_house"
        And a professional "dr_house" exists with specialty "MEDICINA"
        And the clinic member "dr_house" also has the role "OWNER"
        And I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        And a clinic member "recep" with role "SECRETARY" in clinic "dr_house"
        When I send a "POST" request to "/api/v1/patients" with:
            | name           | Cashier Patient                 |
            | documentId     | 444.555.666-77                  |
            | professionalId | ${ref:id:professional:dr_house} |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "patient" id for "cashier_patient"
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:cashier_patient}        |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house}          |
            | startAt            | ${ref:date:nextYear:09-10T09:00:00.000Z} |
            | endAt              | ${ref:date:nextYear:09-10T10:00:00.000Z} |
            | type               | FIRST_VISIT                              |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "appointment" id for "cashier_appt"

    Scenario: A payment at the counter needs an open cash register
        When I send a "GET" request to "/api/v1/cashiers/current"
        Then the request should succeed with a 200 status code
        And the response should match:
            """JSON
            {"enabled": true, "cashier": null}
            """
        When I send a "POST" request to "/api/v1/appointments/${ref:id:appointment:cashier_appt}/payment" with:
            | paymentMethod | PIX |
            | amountBrl     | 100 |
        Then the request should fail with a 409 status code
        And the response should contain:
            | detail | cashier.not_open |

    Scenario: A shift opens with change, takes payments, reinforcements and withdrawals, and closes with a difference
        Given I am signed in as "recep" with clinic member "${ref:id:clinicMember:recep}"
        When I send a "POST" request to "/api/v1/cashiers" with:
            | openingFloatBrl | 100 |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "cashier" id for "recep_shift"
        When I send a "POST" request to "/api/v1/cashiers" with:
            | openingFloatBrl | 0 |
        Then the request should fail with a 409 status code
        And the response should contain:
            | detail | cashier.already_open |
        When I send a "POST" request to "/api/v1/appointments/${ref:id:appointment:cashier_appt}/payment" with body:
            """JSON
            {
                "paymentMethod": "CASH",
                "amountBrl": 250,
                "parts": [
                    {"paymentMethod": "CASH", "amountBrl": 200},
                    {"paymentMethod": "PIX", "amountBrl": 50}
                ]
            }
            """
        Then the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/cashiers/${ref:id:cashier:recep_shift}/reinforcements" with:
            | amountBrl | 30            |
            | reason    | Troco do cofre |
        Then the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/cashiers/${ref:id:cashier:recep_shift}/withdrawals" with:
            | amountBrl | 1000  |
            | reason    | Cofre |
        Then the request should fail with a 409 status code
        And the response should contain:
            | detail | cashier.insufficient_cash |
        When I send a "POST" request to "/api/v1/cashiers/${ref:id:cashier:recep_shift}/withdrawals" with:
            | amountBrl | 80    |
            | reason    | Cofre |
        Then the request should succeed with a 201 status code
        And the response should contain the JSON:
            """JSON
            {
                "status": "OPEN",
                "openingFloatBrl": 100,
                "expectedCashBrl": 250,
                "totals": [
                    {"paymentMethod": "CASH", "expectedBrl": 250, "declaredBrl": null},
                    {"paymentMethod": "PIX", "expectedBrl": 50, "declaredBrl": null}
                ]
            }
            """
        When I send a "POST" request to "/api/v1/cashiers/${ref:id:cashier:recep_shift}/close" with body:
            """JSON
            {
                "declared": [
                    {"paymentMethod": "CASH", "amountBrl": 245},
                    {"paymentMethod": "PIX", "amountBrl": 50}
                ]
            }
            """
        Then the request should succeed with a 201 status code
        And the response should contain the JSON:
            """JSON
            {
                "status": "CLOSED",
                "differenceBrl": -5,
                "totals": [{"paymentMethod": "CASH", "expectedBrl": 250, "declaredBrl": 245, "differenceBrl": -5}]
            }
            """
        When I send a "POST" request to "/api/v1/cashiers/${ref:id:cashier:recep_shift}/reconcile" with:
            | note | Conferido |
        Then the request should fail with a 403 status code
        Given I am signed in as "dr_house" with clinic member "${ref:id:clinicMember:dr_house}"
        When I send a "POST" request to "/api/v1/cashiers/${ref:id:cashier:recep_shift}/reconcile" with body:
            """JSON
            {}
            """
        Then the request should fail with a 400 status code
        And the response should contain:
            | detail | cashier.note_required |
        When I send a "POST" request to "/api/v1/cashiers/${ref:id:cashier:recep_shift}/reconcile" with:
            | note | Troco dado a mais |
        Then the request should succeed with a 201 status code
        And the response should contain:
            | status             | DIVERGENT         |
            | reconciliationNote | Troco dado a mais |
        When I send a "GET" request to "/api/v1/cashiers"
        Then the request should succeed with a 200 status code
        And the response should contain the JSON:
            """JSON
            {"totalCount": 1, "data": [{"status": "DIVERGENT", "operatorName": "recep", "differenceBrl": -5}]}
            """

    Scenario: A manager closes the shift of another member, and the next receipt needs a new shift
        Given I am signed in as "recep" with clinic member "${ref:id:clinicMember:recep}"
        When I send a "POST" request to "/api/v1/cashiers" with:
            | openingFloatBrl | 0 |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "cashier" id for "recep_shift"
        Given I am signed in as "dr_house" with clinic member "${ref:id:clinicMember:dr_house}"
        When I send a "POST" request to "/api/v1/cashiers/${ref:id:cashier:recep_shift}/reinforcements" with:
            | amountBrl | 10    |
            | reason    | Troco |
        Then the request should fail with a 403 status code
        When I send a "POST" request to "/api/v1/cashiers/${ref:id:cashier:recep_shift}/close" with body:
            """JSON
            {"declared": []}
            """
        Then the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/cashiers/${ref:id:cashier:recep_shift}/reconcile" with body:
            """JSON
            {}
            """
        Then the request should succeed with a 201 status code
        And the response should contain:
            | status | RECONCILED |
        Given I am signed in as "recep" with clinic member "${ref:id:clinicMember:recep}"
        When I send a "POST" request to "/api/v1/appointments/${ref:id:appointment:cashier_appt}/payment" with:
            | paymentMethod | CASH |
            | amountBrl     | 100  |
        Then the request should fail with a 409 status code
        And the response should contain:
            | detail | cashier.not_open |

    Scenario: A solo account has no cash register until it turns it on
        Given the clinic "dr_house" is a solo account
        When I send a "POST" request to "/api/v1/cashiers" with:
            | openingFloatBrl | 0 |
        Then the request should fail with a 403 status code
        When I send a "POST" request to "/api/v1/appointments/${ref:id:appointment:cashier_appt}/payment" with:
            | paymentMethod | CASH |
            | amountBrl     | 100  |
        Then the request should succeed with a 201 status code
