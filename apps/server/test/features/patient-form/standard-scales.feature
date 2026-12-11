Feature: Standard scales and score over time (F16)
    As a professional I want to apply standard scales without configuring them
    so that I can follow how the patient's scores change over time.

    Background:
        Given the following users exist:
            | Name      | Username | Email               | Password  |
            | Dr. House | dr_house | house@example.com   | H0use.Dr! |
        And I am signed in as "dr_house"
        And a professional "dr_house" exists with specialty "PSICOLOGIA"
        And the clinic member "dr_house" also has the role "OWNER"
        And I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        When I send a "POST" request to "/api/v1/patients" with:
            | name                      | Scale Patient                   |
            | documentId                | 300.400.500-60                  |
            | responsibleProfessionalId | ${ref:id:professional:dr_house} |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "patient" id for "maria"
        And the standard form template "escala_phq9" is saved as "phq9"
        And the standard form template "escala_gad7" is saved as "gad7"

    Scenario: Applying the PHQ-9 gives the score and its band
        When I complete the "phq9" scale with 9 items for patient "maria" scoring 12
        Then the response should contain the JSON:
            """JSON
            {"status": "COMPLETED", "computedJson": {"totalScore": 12, "classification": "Moderada"}}
            """

    Scenario: The PHQ-9 flags suicide risk from item 9
        When I send a "POST" request to "/api/v1/patients/${ref:id:patient:maria}/forms" with:
            | templateId | ${ref:id:form-template:phq9} |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "patient-form" id for "phq9_risk"
        When I send a "POST" request to "/api/v1/patients/${ref:id:patient:maria}/forms/${ref:id:patient-form:phq9_risk}/complete" with body:
            """JSON
            {"answers": [
                {"fieldId": "phq9_1", "valueText": "0"}, {"fieldId": "phq9_2", "valueText": "0"},
                {"fieldId": "phq9_3", "valueText": "0"}, {"fieldId": "phq9_4", "valueText": "0"},
                {"fieldId": "phq9_5", "valueText": "0"}, {"fieldId": "phq9_6", "valueText": "0"},
                {"fieldId": "phq9_7", "valueText": "0"}, {"fieldId": "phq9_8", "valueText": "0"},
                {"fieldId": "phq9_9", "valueText": "2"}
            ]}
            """
        Then the request should succeed with a 201 status code
        And the response should contain the JSON:
            """JSON
            {"computedJson": {"totalScore": 2, "classification": "Mínima", "flags": ["RISCO_SUICIDA"]}}
            """

    Scenario: The score series lists three applications with the bands
        When I complete the "phq9" scale with 9 items for patient "maria" scoring 18
        And I complete the "phq9" scale with 9 items for patient "maria" scoring 11
        And I complete the "phq9" scale with 9 items for patient "maria" scoring 6
        And I complete the "gad7" scale with 7 items for patient "maria" scoring 9
        When I send a "GET" request to "/api/v1/patients/${ref:id:patient:maria}/forms/scores" with the query:
            | templateId | ${ref:id:form-template:phq9} |
        Then the request should succeed with a 200 status code
        And the response should contain the JSON:
            """JSON
            {
                "templateId": "${ref:id:form-template:phq9}",
                "scoreLabel": "Gravidade dos sintomas depressivos",
                "ranges": [{"min": 0, "max": 4, "classification": "Mínima"}, {"min": 20, "max": 27, "classification": "Grave"}],
                "points": [
                    {"totalScore": 18, "classification": "Moderadamente grave"},
                    {"totalScore": 11, "classification": "Moderada"},
                    {"totalScore": 6, "classification": "Leve"}
                ]
            }
            """

    Scenario: Patient forms can be filtered by template
        When I complete the "phq9" scale with 9 items for patient "maria" scoring 3
        And I complete the "gad7" scale with 7 items for patient "maria" scoring 3
        When I send a "GET" request to "/api/v1/patients/${ref:id:patient:maria}/forms" with the query:
            | templateId | ${ref:id:form-template:gad7} |
            | limit      | 10                           |
        Then the request should succeed with a 200 status code
        And the response should contain the JSON:
            """JSON
            {"totalCount": 1, "data": [{"templateId": "${ref:id:form-template:gad7}"}]}
            """
