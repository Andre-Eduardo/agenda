Feature: Today dashboard
    One call builds the dashboard of the day. Each block only comes for who may see it and only
    counts the agendas the user works with.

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
        And "ana" is booked today with "dr_house" and is "completed" for 200 BRL
        And "bruno" is booked today with "dr_house" and is "arrived"
        And "carla" is booked today with "dr_house" and is "no-show"
        And "dani" is booked tomorrow with "dr_house" and is "scheduled" for 150 BRL
        And "edu" is booked today with "dr_wilson" and is "confirmed"

    Scenario: The owner sees every block for the whole clinic
        Then the today dashboard shows:
            | agenda.total                 | 4       |
            | agenda.completed             | 1       |
            | agenda.waiting               | 1       |
            | agenda.missed                | 1       |
            | agenda.upcoming              | 1       |
            | money.expectedBrl            | 200     |
            | money.receivedBrl            | 0       |
            | money.pendingBrl             | 200     |
            | money.unconfirmedCount       | 1       |
            | money.unconfirmedBrl         | 150     |
            | pendingEvolutions.total      | 1       |
            | pendingEvolutions.items.0.patientName | Dashboard ana |
            | receptionTasks.open          | 1       |
            | activity.arrivals.length     | 2       |
            | activity.payments            | present |
            | recovery.unconfirmed.count   | 1       |

    Scenario: The reception sees only the granted agenda and no money or evolutions
        Given I am signed in as "recep" with clinic member "${ref:id:clinicMember:recep}"
        Then the today dashboard shows:
            | agenda.total             | 3       |
            | agenda.waiting           | 1       |
            | money                    | absent  |
            | pendingEvolutions        | absent  |
            | receptionTasks.open      | 1       |
            | activity.arrivals.length | 2       |

    Scenario: A professional sees only the own agenda and the own pending evolutions
        Given I am signed in as "dr_wilson" with clinic member "${ref:id:clinicMember:dr_wilson}"
        Then the today dashboard shows:
            | agenda.total            | 1      |
            | agenda.upcoming         | 1      |
            | money                   | absent |
            | pendingEvolutions.total | 0      |
            | receptionTasks          | absent |
            | recovery                | absent |
