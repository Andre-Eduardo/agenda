Feature: Clinical text encrypted at rest
    The free text of the clinical record is stored encrypted with the clinic key, so a database
    dump does not reveal it, while the API keeps returning it in plain text.

    Background:
        Given the following users exist:
            | Name      | Username | Email             | Password  |
            | Dr. House | dr_house | house@example.com | H0use.Dr! |
        And I am signed in as "dr_house"
        And a professional "dr_house" exists with specialty "MEDICINA"
        And I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        When I send a "POST" request to "/api/v1/patients" with:
            | name                      | Encrypted Patient               |
            | documentId                | 300.400.500-60                  |
            | responsibleProfessionalId | ${ref:id:professional:dr_house} |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "patient" id for "enc_patient"

    Scenario: The database holds only ciphertext and the API returns the text
        When I send a "POST" request to "/api/v1/records" with:
            | patientId                 | ${ref:id:patient:enc_patient}               |
            | responsibleProfessionalId | ${ref:id:professional:dr_house}             |
            | title                     | Follow-up consultation                      |
            | subjective                | Patient reports persistent headache         |
            | assessment                | Tension headache                            |
            | plan                      | Analgesics as needed                        |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "record" id for "enc_soap"
        And the record "enc_soap" should be stored encrypted without "headache"
        When I send a "GET" request to "/api/v1/records/${ref:id:record:enc_soap}"
        Then the request should succeed with a 200 status code
        And the response should contain:
            | title      | Follow-up consultation              |
            | subjective | Patient reports persistent headache |
            | assessment | Tension headache                    |

    Scenario: Updating a record keeps the new text encrypted
        When I send a "POST" request to "/api/v1/records" with:
            | patientId                 | ${ref:id:patient:enc_patient}   |
            | responsibleProfessionalId | ${ref:id:professional:dr_house} |
            | description               | First version                   |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "record" id for "enc_update"
        When I send a "PUT" request to "/api/v1/records/${ref:id:record:enc_update}" with:
            | description | Second version with diagnosis |
        Then the request should succeed with a 200 status code
        And the response should contain:
            | description | Second version with diagnosis |
        And the record "enc_update" should be stored encrypted without "diagnosis"

    Scenario: Searching by term still finds encrypted descriptions
        When I send a "POST" request to "/api/v1/records" with:
            | patientId                 | ${ref:id:patient:enc_patient}   |
            | responsibleProfessionalId | ${ref:id:professional:dr_house} |
            | description               | Dor lombar crônica              |
        Then the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/records" with:
            | patientId                 | ${ref:id:patient:enc_patient}   |
            | responsibleProfessionalId | ${ref:id:professional:dr_house} |
            | description               | Consulta de rotina              |
        Then the request should succeed with a 201 status code
        And searching the records of patient "enc_patient" for "LOMBAR" should return only "Dor lombar crônica"

    Scenario: Records written before encryption are still readable
        When I send a "POST" request to "/api/v1/records" with:
            | patientId                 | ${ref:id:patient:enc_patient}   |
            | responsibleProfessionalId | ${ref:id:professional:dr_house} |
            | description               | Encrypted note                  |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "record" id for "enc_new"
        Given a record "enc_legacy" was stored in plain text like "enc_new" with description "Legacy plain note"
        When I send a "GET" request to "/api/v1/records/${ref:id:record:enc_legacy}"
        Then the request should succeed with a 200 status code
        And the response should contain:
            | description | Legacy plain note |
        And searching the records of patient "enc_patient" for "legacy" should return only "Legacy plain note"
