import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {CashierDto} from '@application/cashier/dtos';
import {CashierView} from '@application/cashier/services/cashier-view';
import type {CashierId} from '@domain/cashier/entities';

export type GetCashierCommand = {id: CashierId};

@Injectable()
export class GetCashierService implements ApplicationService<GetCashierCommand, CashierDto> {
    constructor(private readonly cashierView: CashierView) {}

    async execute({actor, payload}: Command<GetCashierCommand>): Promise<CashierDto> {
        return this.cashierView.toDto(await this.cashierView.load(actor, payload.id));
    }
}
