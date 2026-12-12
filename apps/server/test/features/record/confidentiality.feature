Feature: Confidential records (F22)
    As a psychologist I want my session records to be readable only by me
    so that the clinic, other professionals and the AI never see their content without my consent.

    Background:
        Given the following users exist:
            | Name       | Username  | Email               | Password  |
            | Dr. House  | dr_house  | house@example.com   | H0use.Dr! |
            | Dr. Freud  | dr_freud  | freud@example.com   | Fr3ud.Dr! |
            | Dr. Wilson | dr_wilson | wilson@example.com  | W1ls0n!1  |
        And I am signed in as "dr_house"
        And a professional "dr_house" exists with specialty "MEDICINA"
        And the clinic member "dr_house" also has the role "OWNER"
        And the clinic "dr_house" has a plan for 5 professionals
        And I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        And a clinic member "dr_freud" with role "PROFESSIONAL" in clinic "${ref:id:clinic:dr_house}"
        And a clinic member "dr_wilson" with role "PROFESSIONAL" in clinic "${ref:id:clinic:dr_house}"
        And the clinic member "dr_freud" becomes a professional with specialty "Psicologia clínica"
        And I am signed in as "dr_freud" with clinic member "${ref:id:clinicMember:dr_freud}"
        When I send a "POST" request to "/api/v1/patients" with:
            | name                      | Paciente da Psicologia           |
            | documentId                | 321.654.987-00                   |
            | responsibleProfessionalId | ${ref:id:professional:dr_freud}  |
        And I save the response field "id" as "patient" id for "psy_patient"
        And I send a "POST" request to "/api/v1/records" with:
            | patientId                 | ${ref:id:patient:psy_patient}   |
            | responsibleProfessionalId | ${ref:id:professional:dr_freud} |
            | templateType              | DAP                             |
            | recordKind                | SESSION_EVOLUTION               |
            | subjective                | Relato sigiloso da sessão       |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "record" id for "session"

    Scenario: The author reads the session and the read is audited
        When I send a "GET" request to "/api/v1/records/${ref:id:record:session}"
        Then the request should succeed with a 200 status code
        And the response should contain:
            | subjective      | Relato sigiloso da sessão |
            | confidentiality | AUTHOR_ONLY               |
            | recordKind      | SESSION_EVOLUTION         |
            | redacted        | false                     |
        And the audit trail of clinic "dr_house" should show "CONFIDENTIAL_RECORD:READ" by "dr_freud"

    Scenario: A common record cannot be released through the author share
        Given I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        When I send a "POST" request to "/api/v1/patients" with:
            | name                      | Paciente da Clínica             |
            | documentId                | 321.654.987-11                  |
            | responsibleProfessionalId | ${ref:id:professional:dr_house} |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "patient" id for "med_patient"
        When I send a "POST" request to "/api/v1/records" with:
            | patientId                 | ${ref:id:patient:med_patient}   |
            | responsibleProfessionalId | ${ref:id:professional:dr_house} |
            | subjective                | Consulta médica                 |
        Then the request should succeed with a 201 status code
        And the response should contain:
            | confidentiality | STANDARD |
        And I save the response field "id" as "record" id for "medical"
        When I send a "POST" request to "/api/v1/records/${ref:id:record:medical}/access-grants" with:
            | memberId | ${ref:id:clinicMember:dr_wilson} |
            | canView  | true                             |
        Then the request should fail with a 409 status code

    Scenario: A record kind outside the profession profile is rejected
        When I send a "POST" request to "/api/v1/records" with:
            | patientId                 | ${ref:id:patient:psy_patient}   |
            | responsibleProfessionalId | ${ref:id:professional:dr_house} |
            | recordKind                | ANAMNESIS                       |
            | subjective                | Anamnese médica                 |
        Then the request should fail with a 400 status code

    Scenario: The clinic owner cannot read, edit or delete the session
        Given I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        When I send a "GET" request to "/api/v1/records/${ref:id:record:session}"
        Then the request should fail with a 403 status code
        When I send a "PUT" request to "/api/v1/records/${ref:id:record:session}" with:
            | subjective | Edição indevida |
        Then the request should fail with a 403 status code
        When I send a "DELETE" request to "/api/v1/records/${ref:id:record:session}"
        Then the request should fail with a 403 status code
        When I send a "GET" request to "/api/v1/records" with the query:
            | patientId | ${ref:id:patient:psy_patient} |
            | limit     | 10                            |
        Then the request should succeed with a 200 status code
        And the response should contain the JSON:
            """JSON
            {
                "totalCount": 1,
                "data": [{"id": "${ref:id:record:session}", "redacted": true, "subjective": null, "files": []}]
            }
            """
        And the first record title should mention "Sessão de psicologia" and "conteúdo sigiloso"

    Scenario: The clinic owner cannot release the session to someone else
        Given I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        When I send a "POST" request to "/api/v1/document-permissions" with:
            | clinicId   | ${ref:id:clinic:dr_house}        |
            | memberId   | ${ref:id:clinicMember:dr_wilson} |
            | entityType | RECORD                           |
            | entityId   | ${ref:id:record:session}         |
            | canView    | true                             |
        Then the request should fail with a 403 status code
        When I send a "POST" request to "/api/v1/records/${ref:id:record:session}/access-grants" with:
            | memberId | ${ref:id:clinicMember:dr_wilson} |
            | canView  | true                             |
        Then the request should fail with a 403 status code

    Scenario: A super admin only learns that the session happened
        Given the user "dr_house" has the global role "SUPER_ADMIN"
        And I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        When I send a "GET" request to "/api/v1/records/${ref:id:record:session}"
        Then the request should fail with a 403 status code
        When I send a "GET" request to "/api/v1/records" with the query:
            | patientId | ${ref:id:patient:psy_patient} |
            | limit     | 10                            |
        Then the request should succeed with a 200 status code
        And the response should contain the JSON:
            """JSON
            {
                "totalCount": 1,
                "data": [{"id": "${ref:id:record:session}", "redacted": true, "subjective": null, "files": []}]
            }
            """
        And the first record title should mention "Sessão de psicologia" and "conteúdo sigiloso"

    Scenario: The author releases the session to a colleague
        When I send a "GET" request to "/api/v1/clinic-members/directory"
        Then the request should succeed with a 200 status code
        And the response should contain the JSON:
            """JSON
            [{"id": "${ref:id:clinicMember:dr_wilson}", "displayName": "dr_wilson", "roles": ["PROFESSIONAL"]}]
            """
        When I send a "POST" request to "/api/v1/records/${ref:id:record:session}/access-grants" with:
            | memberId | ${ref:id:clinicMember:dr_wilson} |
            | canView  | true                             |
            | reason   | Supervisão clínica               |
        Then the request should succeed with a 200 status code
        And the audit trail of clinic "dr_house" should show "CONFIDENTIAL_RECORD:GRANT" by "dr_freud"
        When I send a "GET" request to "/api/v1/records/${ref:id:record:session}/access-grants"
        Then the request should succeed with a 200 status code
        And the response should contain the JSON:
            """JSON
            [{"memberId": "${ref:id:clinicMember:dr_wilson}", "canView": true}]
            """

    Scenario: A colleague without a grant cannot read the session
        Given I am signed in as "dr_wilson" with clinic member "${ref:id:clinicMember:dr_wilson}"
        When I send a "GET" request to "/api/v1/records/${ref:id:record:session}"
        Then the request should fail with a 403 status code

    Scenario: A colleague with the author's grant reads but cannot edit the session
        Given the author of record "session" granted "dr_wilson" read access
        And I am signed in as "dr_wilson" with clinic member "${ref:id:clinicMember:dr_wilson}"
        When I send a "GET" request to "/api/v1/records/${ref:id:record:session}"
        Then the request should succeed with a 200 status code
        And the response should contain:
            | subjective | Relato sigiloso da sessão |
        And the audit trail of clinic "dr_house" should show "CONFIDENTIAL_RECORD:READ_BY_GRANT" by "dr_wilson"
        When I send a "GET" request to "/api/v1/records" with the query:
            | limit | 10 |
        Then the request should succeed with a 200 status code
        And the response should contain:
            | totalCount | 1 |
        When I send a "PUT" request to "/api/v1/records/${ref:id:record:session}" with:
            | subjective | Edição do supervisor |
        Then the request should fail with a 403 status code

    Scenario: A revoked grant closes the session again
        Given the author of record "session" granted "dr_wilson" read access
        When I send a "POST" request to "/api/v1/records/${ref:id:record:session}/access-grants" with:
            | memberId | ${ref:id:clinicMember:dr_wilson} |
            | canView  | false                            |
        Then the request should succeed with a 200 status code
        Given I am signed in as "dr_wilson" with clinic member "${ref:id:clinicMember:dr_wilson}"
        When I send a "GET" request to "/api/v1/records/${ref:id:record:session}"
        Then the request should fail with a 403 status code

    Scenario: The AI context never receives the session
        Given the clinic "dr_house" has contracted the AI module "AI_CHAT"
        And the clinic member "dr_freud" is released for the AI module "AI_CHAT"
        And the clinic member "dr_freud" also has the role "ADMIN"
        And I am signed in as "dr_freud" with clinic member "${ref:id:clinicMember:dr_freud}"
        When I send a "POST" request to "/api/v1/clinical-chat/context/rebuild" with body:
            """JSON
            {"patientId": "${ref:id:patient:psy_patient}", "reindex": true}
            """
        Then the request should succeed with a 200 status code
        And the response should contain:
            | indexed | 0 |
