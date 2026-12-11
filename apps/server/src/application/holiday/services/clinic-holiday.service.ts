import {Injectable} from '@nestjs/common';
import {CreateClinicHolidayDto, HolidayDto, ListHolidaysDto} from '@application/holiday/dtos';
import {HolidayCalendarService} from '@application/holiday/services/holiday-calendar.service';
import type {Actor} from '@domain/@shared/actor';
import {ResourceNotFoundException} from '@domain/@shared/exceptions';
import {ClinicHolidayRepository} from '@domain/holiday/clinic-holiday.repository';
import {ClinicHoliday, type ClinicHolidayId} from '@domain/holiday/entities';

@Injectable()
export class ClinicHolidayService {
    constructor(
        private readonly repository: ClinicHolidayRepository,
        private readonly calendar: HolidayCalendarService
    ) {}

    list(actor: Actor, {from, to}: ListHolidaysDto): Promise<HolidayDto[]> {
        return this.calendar.list(actor.clinicId, from, to);
    }

    async create(actor: Actor, payload: CreateClinicHolidayDto): Promise<HolidayDto> {
        const holiday = ClinicHoliday.create({
            clinicId: actor.clinicId,
            date: payload.date,
            name: payload.name,
            blocksAgenda: payload.blocksAgenda,
            createdByMemberId: actor.clinicMemberId,
        });

        await this.repository.save(holiday);

        return HolidayDto.fromClinicHoliday(holiday);
    }

    async delete(actor: Actor, id: ClinicHolidayId): Promise<void> {
        const holiday = await this.repository.findById(actor.clinicId, id);

        if (holiday === null) {
            throw new ResourceNotFoundException('clinic_holiday.not_found', id.toString());
        }

        await this.repository.delete(id);
    }
}
