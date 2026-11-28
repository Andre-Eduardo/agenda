import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {ListCashiersDto, PaginatedCashiersDto} from '@application/cashier/dtos';
import {CashierView} from '@application/cashier/services/cashier-view';
import {CashierRepository} from '@domain/cashier/cashier.repository';

/** Histórico de turnos da clínica, mais recentes primeiro. */
@Injectable()
export class ListCashiersService implements ApplicationService<ListCashiersDto, PaginatedCashiersDto> {
    constructor(
        private readonly cashierRepository: CashierRepository,
        private readonly cashierView: CashierView
    ) {}

    async execute({actor, payload}: Command<ListCashiersDto>): Promise<PaginatedCashiersDto> {
        const {page, pageSize, ...filter} = payload;
        const result = await this.cashierRepository.list({clinicId: actor.clinicId, ...filter}, page, pageSize);

        return {data: await this.cashierView.toSummaries(result.data), totalCount: result.totalCount};
    }
}
