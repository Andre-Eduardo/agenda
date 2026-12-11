Feature: Secure user sessions
    Background:
        Given the following users exist:
            | Name     | Username | Email            | Password  |
            | John Doe | john_doe | john@example.com | J0hn.Do3! |

    Scenario: Signing out invalidates the previous access cookie
        When I send a "POST" request to "/api/v1/auth/sign-in" with:
            | username | john_doe_${ref:var:contextId} |
            | password | J0hn.Do3!                    |
        Then the request should succeed with a 200 status code
        And I save the session cookies as "before_logout"
        When I send a "POST" request to "/api/v1/auth/sign-out"
        Then the request should succeed with a 200 status code
        When I use the saved session cookies "before_logout"
        And I send a "GET" request to "/api/v1/user/me"
        Then the request should fail with a 401 status code

    Scenario: Changing the password ends the user's other sessions
        When I send a "POST" request to "/api/v1/auth/sign-in" with:
            | username | john_doe_${ref:var:contextId} |
            | password | J0hn.Do3!                    |
        Then the request should succeed with a 200 status code
        And I save the session cookies as "other_device"
        Given I am signed in as "john_doe"
        When I send a "PATCH" request to "/api/v1/user/change-password" with:
            | oldPassword | J0hn.Do3! |
            | newPassword | N3wPass!1 |
        Then the request should succeed with a 200 status code
        And I should be signed out
        When I use the saved session cookies "other_device"
        And I send a "GET" request to "/api/v1/user/me"
        Then the request should fail with a 401 status code
        When I send a "POST" request to "/api/v1/auth/refresh"
        Then the request should fail with a 401 status code

    Scenario: Reusing the original refresh cookie revokes the rotated session and is audited
        When I send a "POST" request to "/api/v1/auth/sign-in" with:
            | username | john_doe_${ref:var:contextId} |
            | password | J0hn.Do3!                    |
        Then the request should succeed with a 200 status code
        And I save the session cookies as "original"
        When I send a "POST" request to "/api/v1/auth/refresh"
        Then the request should succeed with a 204 status code
        And I save the session cookies as "rotated"
        And I should be signed in as "john_doe"
        When I use the saved session cookies "original"
        And I send a "POST" request to "/api/v1/auth/refresh"
        Then the request should fail with a 401 status code
        And refresh reuse should be audited for "john_doe"
        When I use the saved session cookies "rotated"
        And I send a "GET" request to "/api/v1/user/me"
        Then the request should fail with a 401 status code
        When I send a "POST" request to "/api/v1/auth/refresh"
        Then the request should fail with a 401 status code
