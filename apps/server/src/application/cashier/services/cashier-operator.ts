import type {Actor} from '@domain/@shared/actor';
import {AccessDeniedException, AccessDeniedReason} from '@domain/@shared/exceptions';
import {CashierPermission} from '@domain/auth';
import type {Authorizer} from '@domain/auth/authorizer';
import {type Cashier, CashierExceptions} from '@domain/cashier/entities';

/** Só o operador mexe no próprio caixa; quem confere pode fechar o caixa de outro membro. */
export async function assertCanOperate(
    authorizer: Authorizer,
    actor: Actor,
    cashier: Cashier,
    allowReconciler: boolean
): Promise<void> {
    if (cashier.operatorMemberId.equals(actor.clinicMemberId)) return;

    if (
        allowReconciler &&
        (await authorizer.validate(actor.clinicMemberId, actor.userId, CashierPermission.RECONCILE))
    ) {
        return;
    }

    throw new AccessDeniedException(CashierExceptions.not_operator, AccessDeniedReason.NOT_ALLOWED);
}
