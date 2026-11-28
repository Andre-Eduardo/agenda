import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {CashierDto, ReinforceCashierDto} from '@application/cashier/dtos';
import {assertCanOperate} from '@application/cashier/services/cashier-operator';
import {CashierView} from '@application/cashier/services/cashier-view';
import {Transactional} from '@domain/@shared/repository';
import {centsFromBrl} from '@domain/appointment-payment/brl';
import {Authorizer} from '@domain/auth/authorizer';
import {CashierRepository} from '@domain/cashier/cashier.repository';
import type {CashierId} from '@domain/cashier/entities';

export type ReinforceCashierCommand = ReinforceCashierDto & {id: CashierId};

/** Reforço: dinheiro colocado no caixa durante o turno. */
@Injectable()
export class ReinforceCashierService implements ApplicationService<ReinforceCashierCommand, CashierDto> {
    constructor(
        private readonly cashierRepository: CashierRepository,
        private readonly cashierView: CashierView,
        private readonly authorizer: Authorizer
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<ReinforceCashierCommand>): Promise<CashierDto> {
        const cashier = await this.cashierView.load(actor, payload.id);

        await assertCanOperate(this.authorizer, actor, cashier, false);
        cashier.reinforce(centsFromBrl(payload.amountBrl), payload.reason, actor.clinicMemberId);
        await this.cashierRepository.save(cashier);

        return this.cashierView.toDto(cashier);
    }
}
