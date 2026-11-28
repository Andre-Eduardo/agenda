import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {CashierDto, CloseCashierDto} from '@application/cashier/dtos';
import {assertCanOperate} from '@application/cashier/services/cashier-operator';
import {CashierView} from '@application/cashier/services/cashier-view';
import {Transactional} from '@domain/@shared/repository';
import {centsFromBrl} from '@domain/appointment-payment/brl';
import type {PaymentMethod} from '@domain/appointment-payment/entities';
import {Authorizer} from '@domain/auth/authorizer';
import {CashierRepository} from '@domain/cashier/cashier.repository';
import type {CashierId} from '@domain/cashier/entities';

export type CloseCashierCommand = CloseCashierDto & {id: CashierId};

/** Fecha o turno com o valor contado por forma; quem confere pode fechar o caixa de outro. */
@Injectable()
export class CloseCashierService implements ApplicationService<CloseCashierCommand, CashierDto> {
    constructor(
        private readonly cashierRepository: CashierRepository,
        private readonly cashierView: CashierView,
        private readonly authorizer: Authorizer
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<CloseCashierCommand>): Promise<CashierDto> {
        const cashier = await this.cashierView.load(actor, payload.id);

        await assertCanOperate(this.authorizer, actor, cashier, true);

        const {totals} = await this.cashierView.expected(cashier);
        const declared = new Map<PaymentMethod, number>();

        for (const line of payload.declared) {
            declared.set(line.paymentMethod, (declared.get(line.paymentMethod) ?? 0) + centsFromBrl(line.amountBrl));
        }

        cashier.close(declared, totals, actor.clinicMemberId, payload.note ?? null);
        await this.cashierRepository.save(cashier);

        return this.cashierView.toDto(cashier);
    }
}
