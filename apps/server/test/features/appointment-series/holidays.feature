Feature: Clinic holidays
    National holidays come from the calendar; the clinic adds state, city holidays and breaks.
    Booking on a holiday asks for confirmation, like booking outside working hours.

    Background:
        Given the following users exist:
            | Name      | Username | Email             | Password  |
            | Dr. House | dr_house | house@example.com | H0use.Dr! |
        And I am signed in as "dr_house"
        And a professional "dr_house" exists with specialty "MEDICINA"
        And I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        And the clinic member "dr_house" also has the role "OWNER"
        When I send a "POST" request to "/api/v1/patients" with:
            | name           | João Silva                      |
            | documentId     | 999.888.777-66                  |
            | professionalId | ${ref:id:professional:dr_house} |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "patient" id for "joao"

    Scenario: List national and clinic holidays, then remove the clinic one
        When I send a "POST" request to "/api/v1/holidays" with:
            | date | ${ref:date:nextYear:08-15} |
            | name | Padroeira da cidade        |
        Then the request should succeed with a 201 status code
        And the response should contain:
            | source       | CLINIC |
            | blocksAgenda | true   |
        And I save the response field "id" as "holiday" id for "patron"
        When I send a "GET" request to "/api/v1/holidays?from=${ref:date:nextYear:08-01}&to=${ref:date:nextYear:09-30}"
        Then the request should succeed with a 200 status code
        And the response should match:
            """JSON
            [
                {"id": "${ref:id:holiday:patron}", "date": "${ref:date:nextYear:08-15}", "name": "Padroeira da cidade", "source": "CLINIC", "blocksAgenda": true},
                {"id": null, "date": "${ref:date:nextYear:09-07}", "name": "Independência do Brasil", "source": "NATIONAL", "blocksAgenda": true}
            ]
            """
        When I send a "DELETE" request to "/api/v1/holidays/${ref:id:holiday:patron}"
        Then the request should succeed with a 204 status code
        When I send a "GET" request to "/api/v1/holidays?from=${ref:date:nextYear:08-01}&to=${ref:date:nextYear:08-31}"
        Then the request should succeed with a 200 status code
        And the response should match:
            """JSON
            []
            """

    Scenario: Booking on a clinic holiday asks for confirmation
        Given I send a "POST" request to "/api/v1/holidays" with:
            | date | ${ref:date:nextYear:08-15} |
            | name | Padroeira da cidade        |
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:joao}                   |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house}          |
            | startAt            | ${ref:date:nextYear:08-15T13:00:00.000Z} |
            | endAt              | ${ref:date:nextYear:08-15T14:00:00.000Z} |
            | type               | FIRST_VISIT                              |
        Then the request should fail with a 409 status code
        And the response should contain:
            | detail | appointment.holiday |
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId                  | ${ref:id:patient:joao}                   |
            | attendedByMemberId         | ${ref:id:clinicMember:dr_house}          |
            | startAt                    | ${ref:date:nextYear:08-15T13:00:00.000Z} |
            | endAt                      | ${ref:date:nextYear:08-15T14:00:00.000Z} |
            | type                       | FIRST_VISIT                              |
            | confirmOutsideAvailability | true                                     |
        Then the request should succeed with a 201 status code

    Scenario: A holiday that does not block the agenda only shows on the calendar
        Given I send a "POST" request to "/api/v1/holidays" with:
            | date         | ${ref:date:nextYear:08-16} |
            | name         | Recesso parcial            |
            | blocksAgenda | false                      |
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:joao}                   |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house}          |
            | startAt            | ${ref:date:nextYear:08-16T13:00:00.000Z} |
            | endAt              | ${ref:date:nextYear:08-16T14:00:00.000Z} |
            | type               | FIRST_VISIT                              |
        Then the request should succeed with a 201 status code
