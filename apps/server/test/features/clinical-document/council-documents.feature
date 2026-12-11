Feature: Council documents for psychology and physiotherapy (F21)
    As a psychologist or physiotherapist I want to issue the documents of my council
    so that the PDF follows the CFP and CREFITO rules and carries my own registration.

    Background:
        Given the following users exist:
            | Name       | Username | Email              | Password  |
            | Dr. House  | dr_house | house@example.com  | H0use.Dr! |
            | Dr. Freud  | dr_freud | freud@example.com  | Fr3ud.Dr! |
            | Dra. Fisio | dr_fisio | fisio@example.com  | F1s10.Dr! |
        And I am signed in as "dr_house"
        And a professional "dr_house" exists with specialty "MEDICINA"
        And the clinic member "dr_house" also has the role "OWNER"
        And the clinic "dr_house" has a plan for 5 professionals
        And I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        And a clinic member "dr_freud" with role "PROFESSIONAL" in clinic "${ref:id:clinic:dr_house}"
        And a clinic member "dr_fisio" with role "PROFESSIONAL" in clinic "${ref:id:clinic:dr_house}"
        And the clinic member "dr_freud" becomes a professional with specialty "Psicologia clínica"
        And the clinic member "dr_fisio" becomes a professional with specialty "Fisioterapia"
        And the professional "dr_freud" is registered in council "CRP" of "SP" under number "06/123456"
        And I am signed in as "dr_freud" with clinic member "${ref:id:clinicMember:dr_freud}"
        And I send a "POST" request to "/api/v1/patients" with:
            | name                      | Paciente do Conselho            |
            | documentId                | 456.789.123-00                  |
            | responsibleProfessionalId | ${ref:id:professional:dr_freud} |
        And I save the response field "id" as "patient" id for "council_patient"

    Scenario: A psychologist cannot issue a medical prescription
        Given I am signed in as "dr_freud" with clinic member "${ref:id:clinicMember:dr_freud}"
        When I send a "POST" request to "/api/v1/clinical-documents" with body:
            """JSON
            {
                "type": "PRESCRIPTION",
                "patientId": "${ref:id:patient:council_patient}",
                "responsibleProfessionalId": "${ref:id:professional:dr_freud}",
                "contentJson": {"__type": "PRESCRIPTION", "medications": [{"name": "Dipirona", "dosage": "500mg", "frequency": "6/6h", "duration": "3 dias"}]}
            }
            """
        Then the request should fail with a 400 status code

    Scenario: An expert report without references is rejected
        Given I am signed in as "dr_freud" with clinic member "${ref:id:clinicMember:dr_freud}"
        When I send a "POST" request to "/api/v1/clinical-documents" with body:
            """JSON
            {
                "type": "PSY_EXPERT_REPORT",
                "patientId": "${ref:id:patient:council_patient}",
                "responsibleProfessionalId": "${ref:id:professional:dr_freud}",
                "contentJson": {
                    "__type": "PSY_EXPERT_REPORT",
                    "requester": "Vara de Família",
                    "purpose": "Avaliação para processo judicial",
                    "demand": "Avaliação solicitada pelo juízo",
                    "procedure": "Entrevistas e testes",
                    "analysis": "Análise dos dados",
                    "conclusion": "Conclusão técnica"
                }
            }
            """
        Then the request should fail with a 400 status code

    Scenario: A psychological report is issued, kept confidential and copied to the record
        Given I am signed in as "dr_freud" with clinic member "${ref:id:clinicMember:dr_freud}"
        When I send a "POST" request to "/api/v1/clinical-documents" with body:
            """JSON
            {
                "type": "PSY_REPORT",
                "patientId": "${ref:id:patient:council_patient}",
                "responsibleProfessionalId": "${ref:id:professional:dr_freud}",
                "contentJson": {
                    "__type": "PSY_REPORT",
                    "requester": "Escola Municipal",
                    "purpose": "Acompanhamento escolar",
                    "demand": "Dificuldade de concentração",
                    "procedure": "Oito sessões de avaliação",
                    "analysis": "Sinais compatíveis com ansiedade",
                    "conclusion": "Indicado seguimento psicoterápico"
                }
            }
            """
        And I save the response field "id" as "clinicalDocument" id for "psy_report"
        And I send a "POST" request to "/api/v1/clinical-documents/${ref:id:clinicalDocument:psy_report}/generate"
        Then the request should succeed with a 200 status code
        And the response should contain:
            | status | GENERATED |
        When I send a "GET" request to "/api/v1/records" with the query:
            | patientId | ${ref:id:patient:council_patient} |
            | limit     | 10                                |
        Then the first record should have kind "ISSUED_DOCUMENT" and confidentiality "AUTHOR_ONLY"

    Scenario: Other members of the clinic do not see psychological documents
        Given I am signed in as "dr_freud" with clinic member "${ref:id:clinicMember:dr_freud}"
        When I send a "POST" request to "/api/v1/clinical-documents" with body:
            """JSON
            {
                "type": "PSY_DECLARATION",
                "patientId": "${ref:id:patient:council_patient}",
                "responsibleProfessionalId": "${ref:id:professional:dr_freud}",
                "contentJson": {"__type": "PSY_DECLARATION", "requester": "Empresa", "purpose": "Justificar ausência", "attendance": "Compareceu às 14h"}
            }
            """
        And I save the response field "id" as "clinicalDocument" id for "psy_declaration"
        Given I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        When I send a "GET" request to "/api/v1/clinical-documents/${ref:id:clinicalDocument:psy_declaration}"
        Then the request should fail with a 403 status code
        And the response should contain:
            | detail | Confidential document access denied. |
        When I send a "GET" request to "/api/v1/patients/${ref:id:patient:council_patient}/clinical-documents" with the query:
            | limit | 10 |
        Then the request should succeed with a 200 status code
        And the response should contain:
            | totalCount | 0 |
        Given I am signed in as "dr_freud" with clinic member "${ref:id:clinicMember:dr_freud}"
        When I send a "GET" request to "/api/v1/patients/${ref:id:patient:council_patient}/clinical-documents" with the query:
            | limit | 10 |
        Then the response should contain:
            | totalCount | 1 |

    Scenario: A physiotherapist without council registration cannot generate the PDF
        Given I am signed in as "dr_fisio" with clinic member "${ref:id:clinicMember:dr_fisio}"
        And the physiotherapist "dr_fisio" has the patient "physio_patient"
        When I send a "POST" request to "/api/v1/clinical-documents" with body:
            """JSON
            {
                "type": "PHYSIO_CERTIFICATE",
                "patientId": "${ref:id:patient:physio_patient}",
                "responsibleProfessionalId": "${ref:id:professional:dr_fisio}",
                "contentJson": {"__type": "PHYSIO_CERTIFICATE", "purpose": "Trabalho", "attendance": "Sessão das 9h às 10h"}
            }
            """
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "clinicalDocument" id for "physio_certificate"
        When I send a "POST" request to "/api/v1/clinical-documents/${ref:id:clinicalDocument:physio_certificate}/generate"
        Then the request should fail with a 409 status code

    Scenario: A physiotherapist issues a report with the CREFITO registration
        Given the professional "dr_fisio" is registered in council "CREFITO" of "SP" under number "123456-F"
        And I am signed in as "dr_fisio" with clinic member "${ref:id:clinicMember:dr_fisio}"
        And the physiotherapist "dr_fisio" has the patient "physio_patient"
        When I send a "POST" request to "/api/v1/clinical-documents" with body:
            """JSON
            {
                "type": "PHYSIO_REPORT",
                "patientId": "${ref:id:patient:physio_patient}",
                "responsibleProfessionalId": "${ref:id:professional:dr_fisio}",
                "contentJson": {
                    "__type": "PHYSIO_REPORT",
                    "purpose": "Retorno ao trabalho",
                    "periodStart": "2026-10-01",
                    "periodEnd": "2026-11-30",
                    "sessions": 16,
                    "diagnosis": "Lombalgia mecânica",
                    "treatment": "Cinesioterapia e terapia manual",
                    "evolution": "Melhora da dor e da mobilidade",
                    "conclusion": "Apto ao retorno"
                }
            }
            """
        And I save the response field "id" as "clinicalDocument" id for "physio_report"
        And I send a "POST" request to "/api/v1/clinical-documents/${ref:id:clinicalDocument:physio_report}/generate"
        Then the request should succeed with a 200 status code
        And the response should contain:
            | status | GENERATED |
