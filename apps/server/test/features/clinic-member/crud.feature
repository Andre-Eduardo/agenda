Feature: Clinic member CRUD (POST / GET)
    As a clinic owner I want to invite and list members
    so that I can control who has access to the clinic.

    Background:
        Given the following users exist:
            | Name       | Username  | Email               | Password  |
            | Dr. House  | dr_house  | house@example.com   | H0use.Dr! |
            | Dr. Wilson | dr_wilson | wilson@example.com  | W1ls0n!1   |
        And I am signed in as "dr_house"
        And a professional "dr_house" exists with specialty "MEDICINA"
        And the clinic member "dr_house" also has the role "OWNER"
        And I am signed in as "dr_house" with clinic member "${ref:id:clinicMember:dr_house}"

    Scenario: Invite a member and verify invitedByMemberId is populated
        Given the clinic "dr_house" has a plan for 5 professionals
        When I send a "POST" request to "/api/v1/clinic-members" with:
            | clinicId    | ${ref:id:clinic:dr_house}   |
            | userId      | ${ref:id:user:dr_wilson}    |
            | roles       | ["PROFESSIONAL"]            |
            | displayName | Dr. Wilson                  |
        Then the request should succeed with a 201 status code
        And the response should contain:
            | clinicId          | ${ref:id:clinic:dr_house}       |
            | roles             | ["PROFESSIONAL"]                |
            | invitedByMemberId | ${ref:id:clinicMember:dr_house} |

    Scenario: List clinic members
        When I send a "GET" request to "/api/v1/clinic-members?clinicId=${ref:id:clinic:dr_house}"
        Then the request should succeed with a 200 status code

    Scenario: Create member with invalid role returns 400
        When I send a "POST" request to "/api/v1/clinic-members" with:
            | clinicId | ${ref:id:clinic:dr_house} |
            | userId   | ${ref:id:user:dr_wilson}  |
            | roles    | ["INVALID_ROLE"]          |
        Then the request should fail with a 400 status code

    Scenario: Create member without authentication returns 401
        Given I sign out
        When I send a "POST" request to "/api/v1/clinic-members" with:
            | clinicId | ${ref:id:clinic:dr_house} |
            | userId   | ${ref:id:user:dr_wilson}  |
            | roles    | ["SECRETARY"]             |
        Then the request should fail with a 401 status code

    Scenario: Create an account and use the first-access link once
        When I send a "POST" request to "/api/v1/clinic-members/accounts" with:
            | name     | Maria Silva                             |
            | username | maria_${ref:var:contextId}              |
            | email    | maria_${ref:var:contextId}@example.com  |
            | roles    | ["SECRETARY"]                           |
        Then the request should succeed with a 201 status code
        And the response should contain:
            | displayName | Maria Silva                   |
            | clinicId    | ${ref:id:clinic:dr_house}     |
            | roles       | ["SECRETARY"]                 |
        And I save the response field "id" as "clinicMember" id for "maria"
        And I save the first-access token from the response for "maria"
        Given I sign out
        When I send a "POST" request to "/api/v1/auth/password-reset/confirm" with:
            | token       | ${ref:id:accessToken:maria} |
            | newPassword | M4ria.F1rst!                |
        Then the request should succeed with a 204 status code
        When I send a "POST" request to "/api/v1/auth/password-reset/confirm" with:
            | token       | ${ref:id:accessToken:maria} |
            | newPassword | M4ria.2econd!               |
        Then the request should fail with a 409 status code
        When I send a "POST" request to "/api/v1/auth/sign-in" with:
            | username | maria_${ref:var:contextId} |
            | password | M4ria.F1rst!               |
        Then the request should succeed with a 200 status code
        When I send a "GET" request to "/api/v1/clinic-members/me"
        Then the response should contain:
            | id    | ${ref:id:clinicMember:maria} |
            | roles | ["SECRETARY"]                |

    Scenario: Link an existing account by email and keep its login
        When I send a "POST" request to "/api/v1/clinic-members/invite-by-email" with:
            | email | wilson_${ref:var:contextId}@example.com |
            | roles | ["SECRETARY"]                            |
        Then the request should succeed with a 201 status code
        And the response should contain:
            | userId      | ${ref:id:user:dr_wilson} |
            | displayName | Dr. Wilson               |
        When I send a "POST" request to "/api/v1/clinic-members/invite-by-email" with:
            | email | wilson_${ref:var:contextId}@example.com |
            | roles | ["VIEWER"]                               |
        Then the request should fail with a 409 status code
        Given I am signed in as "dr_wilson"
        When I send a "GET" request to "/api/v1/clinic-members/me"
        Then the response should contain:
            | roles | ["SECRETARY"] |

    Scenario: Reject both paths when the clinic has reached the professional limit
        When I send a "POST" request to "/api/v1/clinic-members/invite-by-email" with:
            | email             | wilson_${ref:var:contextId}@example.com |
            | roles             | ["PROFESSIONAL"]                         |
            | acceptExtraCharge | true                                     |
        Then the request should fail with a 409 status code
        And the response should contain:
            | detail | clinic_license.seat_limit_reached |
        When I send a "POST" request to "/api/v1/clinic-members/accounts" with:
            | name              | Maria Silva                            |
            | username          | maria_${ref:var:contextId}             |
            | email             | maria_${ref:var:contextId}@example.com |
            | roles             | ["PROFESSIONAL"]                       |
            | acceptExtraCharge | true                                   |
        Then the request should fail with a 409 status code
        And the response should contain:
            | detail | clinic_license.seat_limit_reached |
        When I send a "POST" request to "/api/v1/clinic-members/accounts" with:
            | name     | Maria Silva                            |
            | username | maria_${ref:var:contextId}             |
            | email    | maria_${ref:var:contextId}@example.com |
            | roles    | ["SECRETARY"]                          |
        Then the request should succeed with a 201 status code

    Scenario: Deny account management to a member without permission
        When I send a "POST" request to "/api/v1/clinic-members/invite-by-email" with:
            | email | wilson_${ref:var:contextId}@example.com |
            | roles | ["SECRETARY"]                            |
        Then the request should succeed with a 201 status code
        Given I am signed in as "dr_wilson"
        When I send a "POST" request to "/api/v1/clinic-members/invite-by-email" with:
            | email | other_${ref:var:contextId}@example.com |
            | roles | ["VIEWER"]                             |
        Then the request should fail with a 403 status code
        When I send a "POST" request to "/api/v1/clinic-members/accounts" with:
            | name     | Maria Silva                            |
            | username | maria_${ref:var:contextId}             |
            | email    | maria_${ref:var:contextId}@example.com |
            | roles    | ["SECRETARY"]                          |
        Then the request should fail with a 403 status code

    Scenario: Only one request can take the last professional seat
        Given the clinic "dr_house" has a plan for 2 professionals
        When I create and link a professional at the same time
        Then only one professional should get the last seat
        When I send a "GET" request to "/api/v1/clinics/me/license"
        Then the response should contain:
            | professionals | {"included":2,"extra":0,"max":2,"active":2} |

    Scenario: An administrator cannot grant clinic ownership
        When I send a "POST" request to "/api/v1/clinic-members/invite-by-email" with:
            | email | wilson_${ref:var:contextId}@example.com |
            | roles | ["ADMIN"]                                |
        Then the request should succeed with a 201 status code
        Given I am signed in as "dr_wilson"
        When I send a "POST" request to "/api/v1/clinic-members/invite-by-email" with:
            | email | house_${ref:var:contextId}@example.com |
            | roles | ["OWNER"]                               |
        Then the request should fail with a 403 status code
        And the response should contain:
            | detail | clinic_team.owner_role_forbidden |
