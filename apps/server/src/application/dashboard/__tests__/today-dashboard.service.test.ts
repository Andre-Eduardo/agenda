import {mock} from 'jest-mock-extended';
import type {AttendanceScope} from '@application/attendance/services/attendance-scope.service';
import {TodayDashboardService} from '@application/dashboard/services';
import type {Actor} from '@domain/@shared/actor';
import type {AppointmentRevenue} from '@domain/appointment-payment/appointment-revenue';
import {AppointmentPaymentStatus} from '@domain/appointment-payment/entities';
import {
    AppointmentPaymentPermission,
    AppointmentPermission,
    FinancialReportPermission,
    type Permission,
    ReceptionTaskPermission,
    RecordPermission,
    RecoveryPermission,
} from '@domain/auth';
import type {Authorizer} from '@domain/auth/authorizer';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import type {DashboardRepository} from '@domain/dashboard/dashboard.repository';
import type {RecoveryRepository} from '@domain/recovery/recovery.repository';
import {UserId} from '@domain/user/entities';

function revenue(expectedBrl: number, receivedBrl: number, pendingBrl: number): AppointmentRevenue {
    return {
        expectedBrl,
        receivedBrl,
        pendingBrl,
        paymentMethod: null,
        status: AppointmentPaymentStatus.PENDING,
        paidAt: null,
        insuranceClaimStatus: null,
    };
}

describe('TodayDashboardService', () => {
    const clinicId = ClinicId.generate();
    const memberId = ClinicMemberId.generate();
    const actor: Actor = {userId: UserId.generate(), clinicId, clinicMemberId: memberId, ip: '127.0.0.1'};
    const dashboard = mock<DashboardRepository>();
    const scope = mock<AttendanceScope>();
    const authorizer = mock<Authorizer>();
    const recovery = mock<RecoveryRepository>();
    const service = new TodayDashboardService(dashboard, scope, authorizer, recovery);
    // 14:00 em Brasília (UTC-3).
    const now = new Date('2030-03-12T17:00:00.000Z');

    const counts = {total: 4, waiting: 1, inProgress: 0, completed: 1, missed: 1, upcoming: 1};

    function withPermissions(...permissions: Permission[]) {
        authorizer.getPermissions.mockResolvedValue(new Set(permissions));
    }

    beforeEach(() => {
        jest.resetAllMocks();
        scope.operableAgendas.mockResolvedValue(null);
        dashboard.countAgenda.mockResolvedValue(counts);
        dashboard.revenue.mockResolvedValue([revenue(150, 50, 100), revenue(80.1, 0, 80.1)]);
        dashboard.unconfirmed.mockResolvedValue({count: 2, valueCents: 30_050});
        dashboard.pendingEvolutions.mockResolvedValue({total: 0, items: []});
        dashboard.recentArrivals.mockResolvedValue([]);
        dashboard.recentPayments.mockResolvedValue([]);
        dashboard.countOpenReceptionTasks.mockResolvedValue(3);
        recovery.summary.mockResolvedValue({
            NO_SHOW: {count: 2, valueCents: 30_000},
            OVERDUE_RETURN: {count: 1, valueCents: 0},
            UNCONFIRMED: {count: 0, valueCents: 0},
        });
    });

    it('builds every block for a user with all permissions, using the clinic day in its time zone', async () => {
        withPermissions(
            AppointmentPermission.VIEW,
            FinancialReportPermission.VIEW,
            RecordPermission.CREATE,
            ReceptionTaskPermission.VIEW,
            AppointmentPaymentPermission.VIEW,
            RecoveryPermission.VIEW
        );

        const result = await service.get(actor, now);

        expect(result.recovery?.noShow).toEqual({count: 2, potentialBrl: 300});

        expect(result.date).toBe('2030-03-12');
        expect(result.agenda).toEqual(counts);
        expect(result.money).toEqual({
            expectedBrl: 230.1,
            receivedBrl: 50,
            pendingBrl: 180.1,
            unconfirmedCount: 2,
            unconfirmedBrl: 300.5,
        });
        expect(result.receptionTasks).toEqual({open: 3});
        expect(result.activity?.payments).toEqual([]);
        expect(dashboard.countAgenda).toHaveBeenCalledWith(clinicId, null, {
            from: new Date('2030-03-12T03:00:00.000Z'),
            to: new Date('2030-03-13T03:00:00.000Z'),
        });
        expect(dashboard.unconfirmed).toHaveBeenCalledWith(clinicId, null, {
            from: now,
            to: new Date('2030-03-20T03:00:00.000Z'),
        });
        // OWNER/ADMIN (escopo null) contam as evoluções da clínica inteira.
        expect(dashboard.pendingEvolutions).toHaveBeenCalledWith(
            clinicId,
            null,
            new Date('2030-02-10T03:00:00.000Z'),
            5
        );
    });

    it('omits the blocks the user cannot see', async () => {
        withPermissions(AppointmentPermission.VIEW, ReceptionTaskPermission.VIEW);

        const result = await service.get(actor, now);

        expect(result.agenda).not.toBeNull();
        expect(result.money).toBeNull();
        expect(result.recovery).toBeNull();
        expect(result.pendingEvolutions).toBeNull();
        expect(result.activity?.payments).toBeNull();
        expect(dashboard.revenue).not.toHaveBeenCalled();
        expect(dashboard.pendingEvolutions).not.toHaveBeenCalled();
        expect(dashboard.recentPayments).not.toHaveBeenCalled();
    });

    it('limits a professional to their own agenda and evolutions', async () => {
        const agendas = [memberId];

        scope.operableAgendas.mockResolvedValue(agendas);
        withPermissions(AppointmentPermission.VIEW, RecordPermission.CREATE);

        const result = await service.get(actor, now);

        expect(result.receptionTasks).toBeNull();
        expect(dashboard.countAgenda).toHaveBeenCalledWith(clinicId, agendas, expect.anything());
        expect(dashboard.pendingEvolutions).toHaveBeenCalledWith(clinicId, [memberId], expect.any(Date), 5);
    });
});
