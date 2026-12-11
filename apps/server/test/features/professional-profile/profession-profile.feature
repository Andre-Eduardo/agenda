Feature: Profession profile (F15)
    As a clinic member I want each professional to have a profession profile
    so that records, documents and forms follow the rules of their profession.

    Background:
        Given the following users exist:
            | Name       | Username  | Email                  | Password  |
            | Dr. House  | dr_house  | house@example.com      | H0use.Dr! |
            | Dr. Smith  | dr_smith  | smith@example.com      | Sm1th.Dr! |
        And I am signed in as "dr_house"
        And a professional "dr_house" exists with specialty "MEDICINA"
        And the clinic member "dr_house" also has the role "OWNER"
        And the clinic "dr_house" has a plan for 5 professionals
        And I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        And a clinic member "dr_smith" with role "PROFESSIONAL" in clinic "${ref:id:clinic:dr_house}"

    Scenario: List the profession profiles
        When I send a "GET" request to "/api/v1/profession-profiles"
        Then the request should succeed with a 200 status code
        And the response should contain the JSON:
            """JSON
            [
                {"kind": "MEDICINE", "council": "CRM", "recordTemplate": "SOAP"},
                {"kind": "PHYSIOTHERAPY", "council": "CREFITO", "recordSections": [{"title": "Relato funcional"}]},
                {"kind": "PSYCHOLOGY", "council": "CRP", "recordTemplate": "DAP", "confidentialByDefault": true}
            ]
            """

    Scenario: A professional created as physiotherapist gets the physiotherapy profile
        When I send a "POST" request to "/api/v1/professionals/${ref:id:clinicMember:dr_smith}" with:
            | specialty | Fisioterapia ortopédica |
        Then the request should succeed with a 201 status code
        And the response should contain the JSON:
            """JSON
            {
                "professionKind": "PHYSIOTHERAPY",
                "council": "CREFITO",
                "professionProfile": {"kind": "PHYSIOTHERAPY", "recordTitle": "Evolução fisioterapêutica"}
            }
            """
        When I send a "GET" request to "/api/v1/clinic-members/${ref:id:clinicMember:dr_smith}/profession-profile"
        Then the request should succeed with a 200 status code
        And the response should contain:
            | kind | PHYSIOTHERAPY |

    Scenario: Changing the profession changes the profile
        When I send a "POST" request to "/api/v1/professionals/${ref:id:clinicMember:dr_smith}" with:
            | specialty | Clínica |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "professional" id for "dr_smith"
        When I send a "PUT" request to "/api/v1/professionals/${ref:id:professional:dr_smith}" with:
            | professionKind | PSYCHOLOGY |
            | council        | CRP        |
            | councilState   | SP         |
        Then the request should succeed with a 200 status code
        And the response should contain the JSON:
            """JSON
            {"professionKind": "PSYCHOLOGY", "councilState": "SP", "professionProfile": {"recordTemplate": "DAP"}}
            """

    Scenario: A member without a professional record falls back to medicine
        When I send a "GET" request to "/api/v1/clinic-members/${ref:id:clinicMember:dr_smith}/profession-profile"
        Then the request should succeed with a 200 status code
        And the response should contain:
            | kind | MEDICINE |
