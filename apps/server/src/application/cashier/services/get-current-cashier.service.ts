import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {CurrentCashierDto} from '@application/cashier/dtos';
import {CashierView} from '@application/cashier/services/cashier-view';
import {CashierRepository} from '@domain/cashier/cashier.repository';
import {CashierGate} from '@domain/cashier/services';

/** Caixa aberto do membro atual (ou nenhum) e se a clínica usa caixa. */
@Injectable()
export class GetCurrentCashierService implements ApplicationService<void, CurrentCashierDto> {
    constructor(
        private readonly cashierRepository: CashierRepository,
        private readonly cashierGate: CashierGate,
        private readonly cashierView: CashierView
    ) {}

    async execute({actor}: Command<void>): Promise<CurrentCashierDto> {
        const enabled = await this.cashierGate.isEnabled(actor.clinicId);
        const cashier = await this.cashierRepository.findOpenByOperator(actor.clinicId, actor.clinicMemberId);

        return new CurrentCashierDto(enabled, cashier === null ? null : await this.cashierView.toDto(cashier));
    }
}
