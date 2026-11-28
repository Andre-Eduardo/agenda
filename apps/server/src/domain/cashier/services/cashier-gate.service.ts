import {Injectable} from '@nestjs/common';
import {PreconditionException} from '@domain/@shared/exceptions';
import {toZonedParts} from '@domain/@shared/utils/time-zone';
import {CashierRepository} from '@domain/cashier/cashier.repository';
import {type CashierId, CashierExceptions} from '@domain/cashier/entities';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicRepository} from '@domain/clinic/clinic.repository';
import type {ClinicId} from '@domain/clinic/entities';

/** Dia de caixa (YYYY-MM-DD) no fuso da clínica. */
export function businessDateOf(instant: Date): string {
    return toZonedParts(instant).date;
}

/**
 * Regra do caixa: com o módulo ligado, toda baixa feita no balcão (dinheiro, Pix ou cartão)
 * exige um caixa aberto do membro, aberto hoje. Sem o módulo, a baixa não passa por caixa.
 */
@Injectable()
export class CashierGate {
    constructor(
        private readonly clinicRepository: ClinicRepository,
        private readonly cashierRepository: CashierRepository
    ) {}

    async isEnabled(clinicId: ClinicId): Promise<boolean> {
        const clinic = await this.clinicRepository.findById(clinicId);

        return clinic?.cashierEnabled === true;
    }

    /** Caixa aberto do membro para a baixa, ou null quando a clínica não usa caixa. */
    async cashierForCounter(clinicId: ClinicId, memberId: ClinicMemberId, now = new Date()): Promise<CashierId | null> {
        if (!(await this.isEnabled(clinicId))) return null;

        const cashier = await this.cashierRepository.findOpenByOperator(clinicId, memberId);

        if (cashier === null) {
            throw new PreconditionException(CashierExceptions.not_open);
        }

        if (cashier.businessDate < businessDateOf(now)) {
            throw new PreconditionException(CashierExceptions.stale);
        }

        return cashier.id;
    }
}
