Feature: Appointment series with holidays
    The reception books a whole treatment at once (e.g. 4 weekly sessions), sees a preview
    with holidays and conflicts, and cancels one session, this and the next ones, or all.

    Background:
        Given the following users exist:
            | Name      | Username | Email             | Password  |
            | Dr. House | dr_house | house@example.com | H0use.Dr! |
        And I am signed in as "dr_house"
        And a professional "dr_house" exists with specialty "MEDICINA"
        And I am signed in as "dr_house" with professional "${ref:id:professional:dr_house}"
        And the clinic member "dr_house" also has the role "OWNER"
        When I send a "POST" request to "/api/v1/patients" with:
            | name           | João Silva                      |
            | documentId     | 999.888.777-66                  |
            | professionalId | ${ref:id:professional:dr_house} |
        Then the request should succeed with a 201 status code
        And I save the response field "id" as "patient" id for "joao"

    Scenario: The preview skips the national holiday, extends the series and flags a conflict
        Given I send a "POST" request to "/api/v1/members/${ref:id:clinicMember:dr_house}/working-hours" with:
            | dayOfWeek    | ${ref:weekday:nextYear:11-15} |
            | startTime    | 08:00                         |
            | endTime      | 12:00                         |
            | slotDuration | 30                            |
            | active       | true                          |
        And I send a "POST" request to "/api/v1/appointments" with:
            | patientId          | ${ref:id:patient:joao}                   |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house}          |
            | startAt            | ${ref:date:nextYear:11-22T11:00:00.000Z} |
            | endAt              | ${ref:date:nextYear:11-22T12:00:00.000Z} |
            | type               | FIRST_VISIT                              |
        And the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/appointment-series/preview" with:
            | patientId          | ${ref:id:patient:joao}            |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house}   |
            | type               | RETURN                            |
            | durationMinutes    | 60                                |
            | startDate          | ${ref:date:nextYear:11-01}        |
            | time               | 08:00                             |
            | weekdays           | [${ref:weekday:nextYear:11-15}]   |
            | count              | 4                                 |
        Then the request should succeed with a 200 status code
        And the series preview is:
            | date                       | index | status   | skipped |
            | ${ref:date:nextYear:11-01} | 1     | OK       | false   |
            | ${ref:date:nextYear:11-08} | 2     | OK       | false   |
            | ${ref:date:nextYear:11-15} |       | HOLIDAY  | true    |
            | ${ref:date:nextYear:11-22} | 3     | CONFLICT | false   |
            | ${ref:date:nextYear:11-29} | 4     | OK       | false   |
        And the response should contain:
            | totalSessions | 4 |
            | blockingCount | 1 |
        When I send a "POST" request to "/api/v1/appointment-series" with:
            | patientId          | ${ref:id:patient:joao}            |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house}   |
            | type               | RETURN                            |
            | durationMinutes    | 60                                |
            | startDate          | ${ref:date:nextYear:11-01}        |
            | time               | 08:00                             |
            | weekdays           | [${ref:weekday:nextYear:11-15}]   |
            | count              | 4                                 |
        Then the request should fail with a 409 status code
        When I send a "POST" request to "/api/v1/appointment-series" with:
            | patientId          | ${ref:id:patient:joao}                          |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house}                 |
            | type               | RETURN                                          |
            | durationMinutes    | 60                                              |
            | startDate          | ${ref:date:nextYear:11-01}                      |
            | time               | 08:00                                           |
            | weekdays           | [${ref:weekday:nextYear:11-15}]                 |
            | count              | 4                                               |
            | skipDates          | ["${ref:date:nextYear:11-22}"]                  |
        Then the request should succeed with a 201 status code
        And the series sessions are:
            | index | startAt                                  | status    |
            | 1     | ${ref:date:nextYear:11-01T11:00:00.000Z} | SCHEDULED |
            | 2     | ${ref:date:nextYear:11-08T11:00:00.000Z} | SCHEDULED |
            | 3     | ${ref:date:nextYear:11-29T11:00:00.000Z} | SCHEDULED |
            | 4     | ${ref:date:nextYear:12-06T11:00:00.000Z} | SCHEDULED |

    Scenario: Booking on a holiday needs confirmation, unless the series skips it
        When I send a "POST" request to "/api/v1/appointment-series" with:
            | patientId          | ${ref:id:patient:joao}            |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house}   |
            | type               | RETURN                            |
            | durationMinutes    | 50                                |
            | startDate          | ${ref:date:nextYear:11-15}        |
            | time               | 09:00                             |
            | weekdays           | [${ref:weekday:nextYear:11-15}]   |
            | count              | 2                                 |
            | skipHolidays       | false                             |
        Then the request should fail with a 409 status code
        When I send a "POST" request to "/api/v1/appointment-series" with:
            | patientId                  | ${ref:id:patient:joao}            |
            | attendedByMemberId         | ${ref:id:clinicMember:dr_house}   |
            | type                       | RETURN                            |
            | durationMinutes            | 50                                |
            | startDate                  | ${ref:date:nextYear:11-15}        |
            | time                       | 09:00                             |
            | weekdays                   | [${ref:weekday:nextYear:11-15}]   |
            | count                      | 2                                 |
            | skipHolidays               | false                             |
            | confirmOutsideAvailability | true                              |
        Then the request should succeed with a 201 status code
        And the response should contain:
            | totalSessions | 2 |

    Scenario: Cancel this and the next sessions, then all of them
        Given I send a "POST" request to "/api/v1/appointment-series" with:
            | patientId          | ${ref:id:patient:joao}            |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house}   |
            | type               | RETURN                            |
            | durationMinutes    | 60                                |
            | startDate          | ${ref:date:nextYear:08-02}        |
            | time               | 10:00                             |
            | weekdays           | [${ref:weekday:nextYear:08-02}]   |
            | count              | 4                                 |
        And the request should succeed with a 201 status code
        When I cancel the series from session 3 with scope "FOLLOWING" and reason "Paciente viajou"
        Then the request should succeed with a 200 status code
        And the series sessions are:
            | index | status    |
            | 1     | SCHEDULED |
            | 2     | SCHEDULED |
            | 3     | CANCELLED |
            | 4     | CANCELLED |
        And the response should contain:
            | status | ACTIVE |
        When I cancel the series from session 1 with scope "ALL" and reason ""
        Then the request should fail with a 400 status code
        When I cancel the series from session 1 with scope "ALL" and reason "Alta antecipada"
        Then the request should succeed with a 200 status code
        And the series sessions are:
            | index | status    |
            | 1     | CANCELLED |
            | 2     | CANCELLED |
            | 3     | CANCELLED |
            | 4     | CANCELLED |
        And the response should contain:
            | status | CANCELLED |

    Scenario: A series linked to a package cannot have more sessions than the remaining credits
        Given I send a "POST" request to "/api/v1/cashiers" with:
            | openingFloatBrl | 0 |
        And I send a "POST" request to "/api/v1/package-plans" with:
            | name         | Fisioterapia 3 sessões |
            | totalCredits | 3                      |
            | priceBrl     | 300                    |
        And the request should succeed with a 201 status code
        And I save the response field "id" as "plan" id for "physio"
        And I send a "POST" request to "/api/v1/patients/${ref:id:patient:joao}/packages" with:
            | packagePlanId | ${ref:id:plan:physio} |
            | paymentMethod | PIX                   |
        And the request should succeed with a 201 status code
        And I save the response field "id" as "patientPackage" id for "physio"
        When I send a "POST" request to "/api/v1/appointment-series/preview" with:
            | patientId          | ${ref:id:patient:joao}               |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house}      |
            | type               | RETURN                               |
            | durationMinutes    | 45                                   |
            | startDate          | ${ref:date:nextYear:08-02}           |
            | time               | 14:00                                |
            | weekdays           | [${ref:weekday:nextYear:08-02}]      |
            | count              | 4                                    |
            | patientPackageId   | ${ref:id:patientPackage:physio}      |
        Then the request should succeed with a 200 status code
        And the response should contain:
            | packageAvailableCredits | 3    |
            | exceedsPackage          | true |
        When I send a "POST" request to "/api/v1/appointment-series" with:
            | patientId          | ${ref:id:patient:joao}               |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house}      |
            | type               | RETURN                               |
            | durationMinutes    | 45                                   |
            | startDate          | ${ref:date:nextYear:08-02}           |
            | time               | 14:00                                |
            | weekdays           | [${ref:weekday:nextYear:08-02}]      |
            | count              | 4                                    |
            | patientPackageId   | ${ref:id:patientPackage:physio}      |
        Then the request should fail with a 409 status code
        When I send a "POST" request to "/api/v1/appointment-series" with:
            | patientId          | ${ref:id:patient:joao}               |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house}      |
            | type               | RETURN                               |
            | durationMinutes    | 45                                   |
            | startDate          | ${ref:date:nextYear:08-02}           |
            | time               | 14:00                                |
            | weekdays           | [${ref:weekday:nextYear:08-02}]      |
            | count              | 3                                    |
            | patientPackageId   | ${ref:id:patientPackage:physio}      |
        Then the request should succeed with a 201 status code
        When I send a "POST" request to "/api/v1/appointment-series/preview" with:
            | patientId          | ${ref:id:patient:joao}               |
            | attendedByMemberId | ${ref:id:clinicMember:dr_house}      |
            | type               | RETURN                               |
            | durationMinutes    | 45                                   |
            | startDate          | ${ref:date:nextYear:09-01}           |
            | time               | 14:00                                |
            | weekdays           | [${ref:weekday:nextYear:09-01}]      |
            | count              | 1                                    |
            | patientPackageId   | ${ref:id:patientPackage:physio}      |
        Then the request should succeed with a 200 status code
        And the response should contain:
            | packageAvailableCredits | 0    |
            | exceedsPackage          | true |
