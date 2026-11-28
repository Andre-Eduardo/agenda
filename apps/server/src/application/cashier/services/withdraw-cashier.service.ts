import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {CashierDto, WithdrawCashierDto} from '@application/cashier/dtos';
import {assertCanOperate} from '@application/cashier/services/cashier-operator';
import {CashierView} from '@application/cashier/services/cashier-view';
import {Transactional} from '@domain/@shared/repository';
import {centsFromBrl} from '@domain/appointment-payment/brl';
import {PaymentMethod} from '@domain/appointment-payment/entities';
import {Authorizer} from '@domain/auth/authorizer';
import {CashierRepository} from '@domain/cashier/cashier.repository';
import type {CashierId} from '@domain/cashier/entities';
import {FinancialLedger} from '@domain/financial-entry/services';

export type WithdrawCashierCommand = WithdrawCashierDto & {id: CashierId};

/** Sangria: tira dinheiro do caixa, opcionalmente para outra conta (ex.: banco). */
@Injectable()
export class WithdrawCashierService implements ApplicationService<WithdrawCashierCommand, CashierDto> {
    constructor(
        private readonly cashierRepository: CashierRepository,
        private readonly cashierView: CashierView,
        private readonly financialLedger: FinancialLedger,
        private readonly authorizer: Authorizer
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<WithdrawCashierCommand>): Promise<CashierDto> {
        const cashier = await this.cashierView.load(actor, payload.id);

        await assertCanOperate(this.authorizer, actor, cashier, false);

        const destination = payload.destinationAccountId
            ? await this.financialLedger.accountOfClinic(actor.clinicId, payload.destinationAccountId)
            : null;
        const {totals} = await this.cashierView.expected(cashier);

        cashier.withdraw(
            centsFromBrl(payload.amountBrl),
            payload.reason,
            actor.clinicMemberId,
            totals.get(PaymentMethod.CASH) ?? 0,
            destination?.id ?? null
        );
        await this.cashierRepository.save(cashier);

        return this.cashierView.toDto(cashier);
    }
}
