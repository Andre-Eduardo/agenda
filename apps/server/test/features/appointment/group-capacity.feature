Feature: Simultaneous appointments
    A professional can schedule patients together for the same group procedure up to its capacity.

    Background:
        Given the following users exist:
            | Name      | Username | Email               | Password  |
            | Dr. House | dr_house | house@example.com   | H0use.Dr! |
        And I am signed in as "dr_house"
        And a professional "dr_house" exists with specialty "MEDICINA"
        And I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        And the clinic member "dr_house" also has the role "OWNER"
        When I send a "POST" request to "/api/v1/procedures" with:
            | name            | Pilates   |
            | durationMinutes | 45        |
            | color           | GREEN     |
            | priceInCents    | 8000      |
            | modality        | IN_PERSON |
        Then the request should succeed with a 201 status code
        And the response should contain:
            | maxConcurrentPatients | 1 |
        And I save the response field "id" as "procedure" id for "pilates"
        When I send a "POST" request to "/api/v1/patients" with:
            | name       | Pilates Patient 1 |
            | documentId | 100.200.300-41    |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "patient" id for "pilates_1"
        When I send a "POST" request to "/api/v1/patients" with:
            | name       | Pilates Patient 2 |
            | documentId | 100.200.300-42    |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "patient" id for "pilates_2"
        When I send a "POST" request to "/api/v1/patients" with:
            | name       | Pilates Patient 3 |
            | documentId | 100.200.300-43    |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "patient" id for "pilates_3"
        When I send a "POST" request to "/api/v1/patients" with:
            | name       | Pilates Patient 4 |
            | documentId | 100.200.300-44    |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "patient" id for "pilates_4"
        When I send a "POST" request to "/api/v1/patients" with:
            | name       | Pilates Patient 5 |
            | documentId | 100.200.300-45    |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "patient" id for "pilates_5"
        When I send a "POST" request to "/api/v1/patients" with:
            | name       | Pilates Patient 6 |
            | documentId | 100.200.300-46    |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "patient" id for "pilates_6"

    Scenario: The fifth patient gets a place and the sixth is refused
        When I send a "PUT" request to "/api/v1/procedures/${ref:id:procedure:pilates}" with:
            | name                  | Pilates   |
            | durationMinutes       | 45        |
            | color                 | GREEN     |
            | priceInCents          | 8000      |
            | modality              | IN_PERSON |
            | active                | true      |
            | maxConcurrentPatients | 5         |
        Then the request should succeed with a 200 status code
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:pilates_1} |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house} |
            | startAt            | ${ref:date:nextYear:06-01T09:00:00.000Z} |
            | type               | PROCEDURE |
            | procedureId        | ${ref:id:procedure:pilates} |
        Then the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:pilates_2} |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house} |
            | startAt            | ${ref:date:nextYear:06-01T09:00:00.000Z} |
            | type               | PROCEDURE |
            | procedureId        | ${ref:id:procedure:pilates} |
        Then the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:pilates_3} |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house} |
            | startAt            | ${ref:date:nextYear:06-01T09:00:00.000Z} |
            | type               | PROCEDURE |
            | procedureId        | ${ref:id:procedure:pilates} |
        Then the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:pilates_4} |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house} |
            | startAt            | ${ref:date:nextYear:06-01T09:00:00.000Z} |
            | type               | PROCEDURE |
            | procedureId        | ${ref:id:procedure:pilates} |
        Then the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:pilates_5} |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house} |
            | startAt            | ${ref:date:nextYear:06-01T09:00:00.000Z} |
            | type               | PROCEDURE |
            | procedureId        | ${ref:id:procedure:pilates} |
        Then the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:pilates_6} |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house} |
            | startAt            | ${ref:date:nextYear:06-01T09:00:00.000Z} |
            | type               | PROCEDURE |
            | procedureId        | ${ref:id:procedure:pilates} |
        Then the request should fail with a 409 status code
        And the response should contain:
            | detail | appointment.group_full |
        When I send a "GET" request to "/api/v1/appointments" with the query:
            | limit    | 10 |
            | dateFrom | ${ref:date:nextYear:06-01T09:00:00.000Z} |
            | dateTo   | ${ref:date:nextYear:06-01T09:00:00.000Z} |
        Then the request should succeed with a 200 status code
        And the response should contain:
            | totalCount | 5 |

    Scenario: The default capacity still rejects overlap
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:pilates_1} |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house} |
            | startAt            | ${ref:date:nextYear:06-01T09:00:00.000Z} |
            | type               | PROCEDURE |
            | procedureId        | ${ref:id:procedure:pilates} |
        Then the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:pilates_2} |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house} |
            | startAt            | ${ref:date:nextYear:06-01T09:00:00.000Z} |
            | type               | PROCEDURE |
            | procedureId        | ${ref:id:procedure:pilates} |
        Then the request should fail with a 409 status code
        And the response should contain:
            | detail | appointment.member_conflict |
        When I send a "GET" request to "/api/v1/appointments" with the query:
            | limit    | 10 |
            | dateFrom | ${ref:date:nextYear:06-01T09:00:00.000Z} |
            | dateTo   | ${ref:date:nextYear:06-01T09:00:00.000Z} |
        Then the request should succeed with a 200 status code
        And the response should contain:
            | totalCount | 1 |

    Scenario: Concurrent requests cannot claim the same last place
        When I send a "PUT" request to "/api/v1/procedures/${ref:id:procedure:pilates}" with:
            | name                  | Pilates   |
            | durationMinutes       | 45        |
            | color                 | GREEN     |
            | priceInCents          | 8000      |
            | modality              | IN_PERSON |
            | active                | true      |
            | maxConcurrentPatients | 5         |
        Then the request should succeed with a 200 status code
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:pilates_1} |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house} |
            | startAt            | ${ref:date:nextYear:06-01T09:00:00.000Z} |
            | type               | PROCEDURE |
            | procedureId        | ${ref:id:procedure:pilates} |
        Then the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:pilates_2} |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house} |
            | startAt            | ${ref:date:nextYear:06-01T09:00:00.000Z} |
            | type               | PROCEDURE |
            | procedureId        | ${ref:id:procedure:pilates} |
        Then the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:pilates_3} |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house} |
            | startAt            | ${ref:date:nextYear:06-01T09:00:00.000Z} |
            | type               | PROCEDURE |
            | procedureId        | ${ref:id:procedure:pilates} |
        Then the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:pilates_4} |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house} |
            | startAt            | ${ref:date:nextYear:06-01T09:00:00.000Z} |
            | type               | PROCEDURE |
            | procedureId        | ${ref:id:procedure:pilates} |
        Then the request should succeed with a 201 status code
        When two patients concurrently request a place in the group:
            | patientId     | attendedByMemberId | startAt | procedureId |
            | ${ref:id:patient:pilates_5} | ${ref:id:clinicMember:dr_house} | ${ref:date:nextYear:06-01T09:00:00.000Z} | ${ref:id:procedure:pilates} |
            | ${ref:id:patient:pilates_6} | ${ref:id:clinicMember:dr_house} | ${ref:date:nextYear:06-01T09:00:00.000Z} | ${ref:id:procedure:pilates} |
        Then one patient books the last place and the other receives group_full
        When I send a "GET" request to "/api/v1/appointments" with the query:
            | limit    | 10 |
            | dateFrom | ${ref:date:nextYear:06-01T09:00:00.000Z} |
            | dateTo   | ${ref:date:nextYear:06-01T09:00:00.000Z} |
        Then the request should succeed with a 200 status code
        And the response should contain:
            | totalCount | 5 |
