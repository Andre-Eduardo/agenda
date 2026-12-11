Feature: Waitlist
    When a visit is cancelled ahead of time, the reception offers the freed slot to the patients
    waiting for it. Whoever accepts first gets the slot.

    Background:
        Given the following users exist:
            | Name       | Username  | Email              | Password   |
            | Dr. House  | dr_house  | house@example.com  | H0use.Dr!  |
            | Dr. Wilson | dr_wilson | wilson@example.com | W1lson.Dr! |
        And I am signed in as "dr_house"
        And a professional "dr_house" exists with specialty "MEDICINA"
        And I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        And the clinic member "dr_house" also has the role "OWNER"
        And the clinic "dr_house" has a plan for 5 professionals
        And a clinic member "dr_wilson" with role "PROFESSIONAL" in clinic "dr_house"
        And "ana" is on the waitlist for "dr_house"
        And "bia" is on the waitlist for any professional
        And "duda" is on the waitlist for "dr_wilson"
        And "caio" has a visit in 1 day with "dr_house"

    Scenario: A cancellation shows the matching patients
        Then there is no opening for "caio+1"
        When the visit "caio+1" is cancelled
        Then the slot of "caio+1" is offered to:
            | ana |
            | bia |

    Scenario: No patient gets more than three offers a day
        Given "ana" already got 3 waitlist offers today
        When the visit "caio+1" is cancelled
        And I offer the slot of "caio+1" by "WHATSAPP" to "ana, bia"
        Then the offer to "ana" was skipped because "DAILY_LIMIT"
        And the offer to "bia" was sent

    Scenario: Accepting books the slot and expires the other offers
        When the visit "caio+1" is cancelled
        And I offer the slot of "caio+1" by "WHATSAPP" to "ana, bia"
        And I accept the waitlist offer to "bia"
        Then the request should succeed with a 200 status code
        And the waitlist shows:
            | ana | ACTIVE |
            | bia | BOOKED |
        And there is no opening for "caio+1"
        When I accept the waitlist offer to "ana"
        Then the request should fail with a 409 status code

    Scenario: The slot taken in the meantime cannot be accepted
        When the visit "caio+1" is cancelled
        And I offer the slot of "caio+1" by "WHATSAPP" to "ana"
        And another patient takes the slot of "caio+1"
        And I accept the waitlist offer to "ana"
        Then the request should fail with a 409 status code
        And the waitlist shows:
            | ana | OFFERED |
