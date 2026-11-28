import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {CashierDto, ReconcileCashierDto} from '@application/cashier/dtos';
import {CashierView} from '@application/cashier/services/cashier-view';
import {Transactional} from '@domain/@shared/repository';
import {CashierRepository} from '@domain/cashier/cashier.repository';
import type {CashierId} from '@domain/cashier/entities';

export type ReconcileCashierCommand = ReconcileCashierDto & {id: CashierId};

/** Conferência do caixa fechado: sem diferença vira conferido; com diferença, exige justificativa. */
@Injectable()
export class ReconcileCashierService implements ApplicationService<ReconcileCashierCommand, CashierDto> {
    constructor(
        private readonly cashierRepository: CashierRepository,
        private readonly cashierView: CashierView
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<ReconcileCashierCommand>): Promise<CashierDto> {
        const cashier = await this.cashierView.load(actor, payload.id);

        cashier.reconcile(actor.clinicMemberId, payload.note ?? null);
        await this.cashierRepository.save(cashier);

        return this.cashierView.toDto(cashier);
    }
}
