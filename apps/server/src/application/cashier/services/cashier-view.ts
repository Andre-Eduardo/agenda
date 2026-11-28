import {Injectable} from '@nestjs/common';
import {AccountMovementDto} from '@application/appointment-payment/dtos';
import {CashierDto, CashierMethodTotalDto, CashierSummaryDto} from '@application/cashier/dtos';
import type {Actor} from '@domain/@shared/actor';
import {ResourceNotFoundException} from '@domain/@shared/exceptions';
import {PaymentMethod} from '@domain/appointment-payment/entities';
import {CashierRepository} from '@domain/cashier/cashier.repository';
import {type Cashier, CashierExceptions, type CashierId, expectedByMethod} from '@domain/cashier/entities';
import {businessDateOf} from '@domain/cashier/services';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {FinancialAccountRepository} from '@domain/financial-account/financial-account.repository';
import type {AccountMovement} from '@domain/financial-entry/entities';

/** Carrega o caixa da clínica e monta a visão com totais e movimentos. */
@Injectable()
export class CashierView {
    constructor(
        private readonly cashierRepository: CashierRepository,
        private readonly financialAccountRepository: FinancialAccountRepository,
        private readonly clinicMemberRepository: ClinicMemberRepository
    ) {}

    async load(actor: Actor, id: CashierId): Promise<Cashier> {
        const cashier = await this.cashierRepository.findById(id);

        // Caixa de outra clínica responde como inexistente.
        if (cashier === null || !cashier.clinicId.equals(actor.clinicId)) {
            throw new ResourceNotFoundException(CashierExceptions.not_found, id.toString());
        }

        return cashier;
    }

    async expected(cashier: Cashier): Promise<{movements: AccountMovement[]; totals: Map<PaymentMethod, number>}> {
        const movements = await this.cashierRepository.movements(cashier.id);

        return {movements, totals: expectedByMethod(movements)};
    }

    async toDto(cashier: Cashier, now = new Date()): Promise<CashierDto> {
        const [{movements, totals}, accounts, names] = await Promise.all([
            this.expected(cashier),
            this.financialAccountRepository.findByClinicId(cashier.clinicId),
            this.clinicMemberRepository.findDisplayNamesByIds(cashier.clinicId, [cashier.operatorMemberId]),
        ]);
        const accountNames = new Map(accounts.map((account) => [account.id.toString(), account.name]));
        const declared = new Map(cashier.closingLines.map((line) => [line.paymentMethod, line]));
        const closed = !cashier.isOpen();

        return new CashierDto({
            cashier,
            operatorName: names.get(cashier.operatorMemberId.toString()) ?? null,
            stale: cashier.isOpen() && cashier.businessDate < businessDateOf(now),
            expectedCashCents: totals.get(PaymentMethod.CASH) ?? 0,
            totals: [...totals.entries()].map(([paymentMethod, expectedCents]) => {
                const line = declared.get(paymentMethod);

                return new CashierMethodTotalDto({
                    paymentMethod,
                    // Fechado, vale o esperado gravado no fechamento.
                    expectedCents: closed && line !== undefined ? line.expectedCents : expectedCents,
                    declaredCents: closed ? (line?.declaredCents ?? 0) : null,
                });
            }),
            movements: movements.map(
                (movement) => new AccountMovementDto(movement, accountNames.get(movement.accountId.toString()) ?? null)
            ),
        });
    }

    async toSummaries(cashiers: Cashier[]): Promise<CashierSummaryDto[]> {
        if (cashiers.length === 0) return [];

        const names = await this.clinicMemberRepository.findDisplayNamesByIds(
            cashiers[0].clinicId,
            cashiers.map((cashier) => cashier.operatorMemberId)
        );

        return cashiers.map(
            (cashier) => new CashierSummaryDto(cashier, names.get(cashier.operatorMemberId.toString()) ?? null)
        );
    }
}
