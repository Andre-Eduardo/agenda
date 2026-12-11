Feature: Structured physiotherapy (F20)
    As a physiotherapist I want structured assessments and quick session notes
    so that pain, range of motion and strength can be compared session by session.

    Background:
        Given the following users exist:
            | Name       | Username | Email              | Password  |
            | Dra. Fisio | dr_fisio | fisio@example.com  | F1s10.Dr! |
        And I am signed in as "dr_fisio"
        And a professional "dr_fisio" exists with specialty "Fisioterapia"
        And the clinic member "dr_fisio" also has the role "OWNER"
        And I am signed in as "dr_fisio" with professional "${ref:id:professional:dr_fisio}"
        And I send a "POST" request to "/api/v1/patients" with:
            | name                      | Paciente da Fisio               |
            | documentId                | 410.520.630-70                  |
            | responsibleProfessionalId | ${ref:id:professional:dr_fisio} |
        And I save the response field "id" as "patient" id for "joao"
        And the standard form template "avaliacao_fisioterapeutica_inicial" is saved as "avaliacao"
        And the standard form template "evolucao_sessao_fisioterapia" is saved as "evolucao"
        And the standard form template "reavaliacao_fisioterapeutica" is saved as "reavaliacao"

    Scenario: The physiotherapy profile offers its conducts and the session evolution
        When I send a "GET" request to "/api/v1/clinic-members/${ref:id:clinicMember:dr_fisio}/profession-profile"
        Then the request should succeed with a 200 status code
        And the response should contain the JSON:
            """JSON
            {"suggestedForms": ["avaliacao_fisioterapeutica_inicial", "evolucao_sessao_fisioterapia", "reavaliacao_fisioterapeutica", "escala_eva", "escala_mrc"]}
            """

    Scenario: An invalid goniometry row is rejected
        When I send a "POST" request to "/api/v1/patients/${ref:id:patient:joao}/forms" with:
            | templateId | ${ref:id:form-template:reavaliacao} |
        And I save the response field "id" as "patient-form" id for "bad"
        And I send a "POST" request to "/api/v1/patients/${ref:id:patient:joao}/forms/${ref:id:patient-form:bad}/complete" with body:
            """JSON
            {"answers": [
                {"fieldId": "eva", "valueNumber": 5},
                {"fieldId": "adm", "valueJson": [{"joint": "joelho", "movement": "flexao", "side": "D", "degrees": 500}]}
            ]}
            """
        Then the request should fail with a 400 status code

    Scenario: Assessment, three sessions and a reassessment build the pain and range of motion series
        When I complete the form "avaliacao" for patient "joao" with the answers:
            """JSON
            [
                {"fieldId": "queixa_principal", "valueText": "Dor no joelho direito ao subir escadas"},
                {"fieldId": "eva", "valueNumber": 8},
                {"fieldId": "mapa_dor", "valueJson": [{"region": "joelho_d", "intensity": 8, "painType": "pontada"}]},
                {"fieldId": "adm", "valueJson": [{"joint": "joelho", "movement": "flexao", "side": "D", "degrees": 90, "reference": 140}]},
                {"fieldId": "forca", "valueJson": [{"group": "extensores_joelho", "side": "D", "grade": 3}]},
                {"fieldId": "testes_especiais", "valueJson": [{"test": "McMurray", "side": "D", "result": "NEGATIVE"}]},
                {"fieldId": "diagnostico_fisioterapeutico", "valueText": "Disfunção femoropatelar à direita"}
            ]
            """
        And I complete the form "evolucao" for patient "joao" with the answers:
            """JSON
            [{"fieldId": "eva", "valueNumber": 7}, {"fieldId": "condutas", "valueJson": ["KINESIOTHERAPY", "CRYOTHERAPY"]}]
            """
        And I complete the form "evolucao" for patient "joao" with the answers:
            """JSON
            [{"fieldId": "eva", "valueNumber": 5}, {"fieldId": "condutas", "valueJson": ["KINESIOTHERAPY"]}, {"fieldId": "resposta", "valueText": "melhora"}]
            """
        And I complete the form "evolucao" for patient "joao" with the answers:
            """JSON
            [{"fieldId": "eva", "valueNumber": 4}, {"fieldId": "condutas", "valueJson": ["MANUAL_THERAPY"]}, {"fieldId": "exercicios_domiciliares", "valueText": "Agachamento parcial 3x10"}]
            """
        And I complete the form "reavaliacao" for patient "joao" with the answers:
            """JSON
            [
                {"fieldId": "eva", "valueNumber": 2},
                {"fieldId": "adm", "valueJson": [{"joint": "joelho", "movement": "flexao", "side": "D", "degrees": 125, "reference": 140}]},
                {"fieldId": "forca", "valueJson": [{"group": "extensores_joelho", "side": "D", "grade": 4}]}
            ]
            """
        And I send a "GET" request to "/api/v1/patients/${ref:id:patient:joao}/forms/measurements" with the query:
            | fieldIds | eva,adm.joelho_flexao_d,forca.extensores_joelho_d,mapa_dor.max_intensity |
        Then the request should succeed with a 200 status code
        And the response should contain the JSON:
            """JSON
            [
                {"fieldId": "adm.joelho_flexao_d", "label": "Joelho — Flexão D", "points": [{"value": 90}, {"value": 125}]},
                {"fieldId": "eva", "points": [{"value": 8}, {"value": 7}, {"value": 5}, {"value": 4}, {"value": 2}]},
                {"fieldId": "forca.extensores_joelho_d", "points": [{"value": 3}, {"value": 4}]},
                {"fieldId": "mapa_dor.max_intensity", "points": [{"value": 8}]}
            ]
            """

    Scenario: A session record keeps the physiotherapy conducts
        When I send a "POST" request to "/api/v1/records" with body:
            """JSON
            {
                "patientId": "${ref:id:patient:joao}",
                "responsibleProfessionalId": "${ref:id:professional:dr_fisio}",
                "subjective": "Refere menos dor ao subir escadas",
                "conductTags": ["KINESIOTHERAPY", "MANUAL_THERAPY", "HOME_EXERCISES"]
            }
            """
        Then the request should succeed with a 201 status code
        And the response should contain the JSON:
            """JSON
            {"conductTags": ["KINESIOTHERAPY", "MANUAL_THERAPY", "HOME_EXERCISES"]}
            """
