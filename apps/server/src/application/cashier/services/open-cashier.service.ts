import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {CashierDto, OpenCashierDto} from '@application/cashier/dtos';
import {CashierView} from '@application/cashier/services/cashier-view';
import {InvalidInputException, PreconditionException} from '@domain/@shared/exceptions';
import {Transactional} from '@domain/@shared/repository';
import {centsFromBrl} from '@domain/appointment-payment/brl';
import {CashierRepository} from '@domain/cashier/cashier.repository';
import {Cashier, CashierExceptions} from '@domain/cashier/entities';
import {businessDateOf, CashierGate} from '@domain/cashier/services';
import {FinancialAccountType} from '@domain/financial-account/entities';
import {FinancialLedger} from '@domain/financial-entry/services';

/** Abre o turno do membro com o troco inicial; um caixa aberto por membro. */
@Injectable()
export class OpenCashierService implements ApplicationService<OpenCashierDto, CashierDto> {
    constructor(
        private readonly cashierRepository: CashierRepository,
        private readonly cashierGate: CashierGate,
        private readonly financialLedger: FinancialLedger,
        private readonly cashierView: CashierView
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<OpenCashierDto>): Promise<CashierDto> {
        if (!(await this.cashierGate.isEnabled(actor.clinicId))) {
            throw new PreconditionException(CashierExceptions.module_disabled);
        }

        if ((await this.cashierRepository.findOpenByOperator(actor.clinicId, actor.clinicMemberId)) !== null) {
            throw new PreconditionException(CashierExceptions.already_open);
        }

        const account = payload.cashAccountId
            ? await this.financialLedger.accountOfClinic(actor.clinicId, payload.cashAccountId)
            : await this.financialLedger.defaultAccount(actor.clinicId, FinancialAccountType.CASH_DRAWER);

        if (account.type !== FinancialAccountType.CASH_DRAWER) {
            throw new InvalidInputException(CashierExceptions.cash_account_required);
        }

        const now = new Date();
        const cashier = Cashier.open(
            {
                clinicId: actor.clinicId,
                operatorMemberId: actor.clinicMemberId,
                cashAccountId: account.id,
                openingFloatCents: centsFromBrl(payload.openingFloatBrl),
                businessDate: businessDateOf(now),
            },
            now
        );

        await this.cashierRepository.save(cashier);

        return this.cashierView.toDto(cashier, now);
    }
}
