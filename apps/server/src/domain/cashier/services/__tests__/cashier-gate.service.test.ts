import {mock} from 'jest-mock-extended';
import {PreconditionException} from '@domain/@shared/exceptions';
import type {CashierRepository} from '@domain/cashier/cashier.repository';
import {Cashier, CashierExceptions} from '@domain/cashier/entities';
import {CashierGate} from '@domain/cashier/services';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicRepository} from '@domain/clinic/clinic.repository';
import {type Clinic, ClinicId} from '@domain/clinic/entities';
import {FinancialAccountId} from '@domain/financial-account/entities';

describe('The cashier gate', () => {
    const clinicId = ClinicId.generate();
    const memberId = ClinicMemberId.generate();
    const now = new Date('2026-11-28T15:00:00Z');
    const clinicRepository = mock<ClinicRepository>();
    const cashierRepository = mock<CashierRepository>();
    const gate = new CashierGate(clinicRepository, cashierRepository);

    function clinicWithCashier(enabled: boolean): Clinic {
        return mock<Clinic>({cashierEnabled: enabled});
    }

    function shift(businessDate: string): Cashier {
        return Cashier.open({
            clinicId,
            operatorMemberId: memberId,
            cashAccountId: FinancialAccountId.generate(),
            openingFloatCents: 0,
            businessDate,
        });
    }

    it('lets the receipt through without a cashier when the module is off', async () => {
        clinicRepository.findById.mockResolvedValue(clinicWithCashier(false));

        await expect(gate.cashierForCounter(clinicId, memberId, now)).resolves.toBeNull();
    });

    it('requires an open cashier when the module is on', async () => {
        clinicRepository.findById.mockResolvedValue(clinicWithCashier(true));
        cashierRepository.findOpenByOperator.mockResolvedValue(null);

        await expect(gate.cashierForCounter(clinicId, memberId, now)).rejects.toThrowWithMessage(
            PreconditionException,
            CashierExceptions.not_open
        );
    });

    it('blocks a cashier left open from a previous day', async () => {
        clinicRepository.findById.mockResolvedValue(clinicWithCashier(true));
        cashierRepository.findOpenByOperator.mockResolvedValue(shift('2026-11-27'));

        await expect(gate.cashierForCounter(clinicId, memberId, now)).rejects.toThrowWithMessage(
            PreconditionException,
            CashierExceptions.stale
        );
    });

    it('returns the open cashier of today', async () => {
        const cashier = shift('2026-11-28');

        clinicRepository.findById.mockResolvedValue(clinicWithCashier(true));
        cashierRepository.findOpenByOperator.mockResolvedValue(cashier);

        await expect(gate.cashierForCounter(clinicId, memberId, now)).resolves.toEqual(cashier.id);
    });
});
