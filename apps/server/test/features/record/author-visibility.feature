Feature: Everyone with access to the record sees each evolution, only the author reads it
    As a professional who shares a patient with colleagues I want to see which evolutions exist,
    when and by whom, so that I know who else treats the patient, while the content stays with
    the author.

    Background:
        Given the following users exist:
            | Name       | Username  | Email              | Password  |
            | Dr. House  | dr_house  | house@example.com  | H0use.Dr! |
            | Dr. Wilson | dr_wilson | wilson@example.com | W1ls0n!1  |
        And I am signed in as "dr_house"
        And a professional "dr_house" exists with specialty "MEDICINA"
        And the clinic member "dr_house" also has the role "OWNER"
        And the clinic "dr_house" has a plan for 5 professionals
        And I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        And a clinic member "dr_wilson" with role "PROFESSIONAL" in clinic "${ref:id:clinic:dr_house}"
        And the clinic member "dr_wilson" becomes a professional with specialty "Fisioterapia"
        When I send a "POST" request to "/api/v1/patients" with:
            | name                      | Paciente Compartilhado          |
            | documentId                | 555.444.333-22                  |
            | responsibleProfessionalId | ${ref:id:professional:dr_house} |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "patient" id for "shared"
        When I send a "POST" request to "/api/v1/clinic-patient-accesses" with:
            | clinicId    | ${ref:id:clinic:dr_house}        |
            | memberId    | ${ref:id:clinicMember:dr_wilson} |
            | patientId   | ${ref:id:patient:shared}         |
            | accessLevel | FULL                             |
        Then the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/records" with:
            | patientId                 | ${ref:id:patient:shared}        |
            | responsibleProfessionalId | ${ref:id:professional:dr_house} |
            | subjective                | Dor torácica ao esforço         |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "record" id for "house_note"

    Scenario: The author reads the evolution and sees who wrote it
        When I send a "GET" request to "/api/v1/records" with the query:
            | patientId | ${ref:id:patient:shared} |
            | limit     | 10                       |
        Then the request should succeed with a 200 status code
        And the response should contain the JSON:
            """JSON
            {
                "totalCount": 1,
                "data": [{
                    "id": "${ref:id:record:house_note}",
                    "redacted": false,
                    "subjective": "Dor torácica ao esforço",
                    "authorName": "dr_house",
                    "responsibleProfessionalName": "dr_house",
                    "responsibleProfessionKind": "MEDICINE"
                }]
            }
            """

    Scenario: A colleague with access to the patient sees that the evolution exists, not its content
        Given I am signed in as "dr_wilson" with clinic member "${ref:id:clinicMember:dr_wilson}"
        When I send a "GET" request to "/api/v1/records" with the query:
            | patientId | ${ref:id:patient:shared} |
            | limit     | 10                       |
        Then the request should succeed with a 200 status code
        And the response should contain the JSON:
            """JSON
            {
                "totalCount": 1,
                "data": [{
                    "id": "${ref:id:record:house_note}",
                    "redacted": true,
                    "confidentiality": "STANDARD",
                    "subjective": null,
                    "files": [],
                    "authorName": "dr_house"
                }]
            }
            """
        And the first record title should mention "Evolução em" and "conteúdo restrito ao autor"
        When I send a "GET" request to "/api/v1/records/${ref:id:record:house_note}"
        Then the request should fail with a 403 status code

    Scenario: Searching by content only reaches evolutions the reader can read
        Given I am signed in as "dr_wilson" with clinic member "${ref:id:clinicMember:dr_wilson}"
        When I send a "GET" request to "/api/v1/records" with the query:
            | patientId | ${ref:id:patient:shared} |
            | term      | torácica                 |
            | limit     | 10                       |
        Then the request should succeed with a 200 status code
        And the response should contain:
            | totalCount | 0 |

    Scenario: A member without access to the patient sees no evolution
        Given I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        When I send a "POST" request to "/api/v1/patients" with:
            | name                      | Paciente Só do House            |
            | documentId                | 555.444.333-99                  |
            | responsibleProfessionalId | ${ref:id:professional:dr_house} |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "patient" id for "private"
        When I send a "POST" request to "/api/v1/records" with:
            | patientId                 | ${ref:id:patient:private}       |
            | responsibleProfessionalId | ${ref:id:professional:dr_house} |
            | subjective                | Consulta reservada              |
        Then the request should succeed with a 201 status code
        Given I am signed in as "dr_wilson" with clinic member "${ref:id:clinicMember:dr_wilson}"
        When I send a "GET" request to "/api/v1/records" with the query:
            | patientId | ${ref:id:patient:private} |
            | limit     | 10                        |
        Then the request should fail with a 403 status code

    Scenario: The care history groups the patient's appointments by professional
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:shared}                 |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house}          |
            | startAt            | ${ref:date:nextYear:06-01T09:00:00.000Z} |
            | endAt              | ${ref:date:nextYear:06-01T10:00:00.000Z} |
            | type               | FIRST_VISIT                              |
            | note               | Observação interna da consulta           |
        Then the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:shared}                 |
            | attendedByMemberId | ${ref:id:clinicMember:dr_wilson}         |
            | startAt            | ${ref:date:nextYear:06-02T09:00:00.000Z} |
            | endAt              | ${ref:date:nextYear:06-02T10:00:00.000Z} |
            | type               | FIRST_VISIT                              |
        Then the request should succeed with a 201 status code
        Given I am signed in as "dr_wilson" with clinic member "${ref:id:clinicMember:dr_wilson}"
        When I send a "GET" request to "/api/v1/patients/${ref:id:patient:shared}/care-history"
        Then the request should succeed with a 200 status code
        And the response should contain the JSON:
            """JSON
            {
                "totalCount": 2,
                "professionals": [
                    {"name": "dr_wilson", "professionKind": "PHYSIOTHERAPY", "totalCount": 1, "upcomingCount": 1},
                    {"name": "dr_house", "professionKind": "MEDICINE", "totalCount": 1, "upcomingCount": 1}
                ],
                "appointments": [
                    {"attendedByName": "dr_wilson", "status": "SCHEDULED", "recordCount": 0},
                    {"attendedByName": "dr_house", "status": "SCHEDULED", "recordCount": 0}
                ]
            }
            """
        And the care history should not expose appointment notes

    Scenario: A member of another clinic cannot read the care history
        Given the following users exist:
            | Name     | Username | Email             | Password  |
            | Dr. Cuddy | dr_cuddy | cuddy@example.com | Cuddy.1!a |
        And I am signed in as "dr_cuddy"
        And a professional "dr_cuddy" exists with specialty "MEDICINA"
        And I am signed in as "dr_cuddy" with professional "${ref:id:professional:dr_cuddy}"
        When I send a "GET" request to "/api/v1/patients/${ref:id:patient:shared}/care-history"
        Then the request should fail with a 403 status code
