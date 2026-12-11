Feature: Recovery queues
    The reception works three lists to bring patients back: who missed a visit and did not book
    again, who is past the return date of the procedure and who has a visit soon not yet confirmed.

    Background:
        Given the following users exist:
            | Name       | Username  | Email              | Password   |
            | Dr. House  | dr_house  | house@example.com  | H0use.Dr!  |
            | Dr. Wilson | dr_wilson | wilson@example.com | W1lson.Dr! |
            | Cuddy      | recep     | cuddy@example.com  | Cuddy.123! |
        And I am signed in as "dr_house"
        And a professional "dr_house" exists with specialty "MEDICINA"
        And I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        And the clinic member "dr_house" also has the role "OWNER"
        And the clinic "dr_house" has a plan for 5 professionals
        And a clinic member "recep" with role "SECRETARY" in clinic "dr_house"
        And a clinic member "dr_wilson" with role "PROFESSIONAL" in clinic "dr_house"
        And the agenda of "dr_house" is granted to "recep"
        And a procedure "Limpeza" with a return every 30 days for 180 BRL

    Scenario: A patient past the return date shows up and leaves the queue once booked again
        Given "bia" had a "completed" visit 40 days ago with "dr_house" for "Limpeza"
        And "caio" had a "completed" visit 10 days ago with "dr_house" for "Limpeza"
        Then the "OVERDUE_RETURN" recovery queue lists:
            | Recovery bia | 180 |
        When "bia" books a visit in 5 days with "dr_house"
        Then the "OVERDUE_RETURN" recovery queue is empty

    Scenario: A missed visit stays in the queue until the patient books again
        Given "ana" had a "no-show" visit 3 days ago with "dr_house"
        And "duda" had a "left without being seen" visit 5 days ago with "dr_house"
        And "eva" had a "no-show" visit 90 days ago with "dr_house"
        And "fabi" had a "no-show" visit 2 days ago with "dr_house"
        And "fabi" has a visit in 1 day with "dr_house"
        Then the "NO_SHOW" recovery queue lists:
            | Recovery duda |
            | Recovery ana  |
        And the recovery summary shows 2 no-shows, 0 overdue returns and 1 unconfirmed

    Scenario: A recent contact hides the patient for a few days
        Given "ana" had a "no-show" visit 3 days ago with "dr_house"
        When I record a "NO_ANSWER" recovery contact by "PHONE" for "ana" in the "NO_SHOW" queue
        Then the "NO_SHOW" recovery queue is empty

    Scenario: The ready-made message goes out and counts as a contact
        Given "gil" has a visit in 1 day with "dr_house"
        Then the "UNCONFIRMED" recovery queue lists:
            | Recovery gil |
        When I send the recovery message by "WHATSAPP" to "gil" in the "UNCONFIRMED" queue
        Then the "UNCONFIRMED" recovery queue is empty

    Scenario: The reception sees only the agendas it works with
        Given "ana" had a "no-show" visit 3 days ago with "dr_house"
        And "hugo" had a "no-show" visit 3 days ago with "dr_wilson"
        And I am signed in as "recep" with clinic member "${ref:id:clinicMember:recep}"
        Then the "NO_SHOW" recovery queue lists:
            | Recovery ana |
