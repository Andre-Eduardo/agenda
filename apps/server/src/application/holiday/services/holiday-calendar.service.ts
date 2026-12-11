import {Injectable} from '@nestjs/common';
import {HolidayDto} from '@application/holiday/dtos';
import {toZonedParts} from '@domain/@shared/utils';
import type {ClinicId} from '@domain/clinic/entities';
import {ClinicHolidayRepository} from '@domain/holiday/clinic-holiday.repository';
import {type HolidayOccurrence, nationalHolidaysBetween} from '@domain/holiday/national-holidays';

/** Junta os feriados nacionais (calculados) e os da clínica (cadastrados). */
@Injectable()
export class HolidayCalendarService {
    constructor(private readonly clinicHolidays: ClinicHolidayRepository) {}

    async list(clinicId: ClinicId, from: string, to: string): Promise<HolidayDto[]> {
        const clinic = await this.clinicHolidays.listBetween(clinicId, from, to);
        const holidays = [
            ...nationalHolidaysBetween(from, to).map((holiday) => new HolidayDto(holiday)),
            ...clinic.map((holiday) => HolidayDto.fromClinicHoliday(holiday)),
        ];

        return holidays.toSorted((left, right) => left.date.localeCompare(right.date));
    }

    /** Feriados que pedem confirmação ao marcar, por data local. */
    async blockingByDate(clinicId: ClinicId, from: string, to: string): Promise<Map<string, HolidayOccurrence>> {
        const holidays = await this.list(clinicId, from, to);
        const byDate = new Map<string, HolidayOccurrence>();

        for (const holiday of holidays) {
            if (holiday.blocksAgenda && !byDate.has(holiday.date)) {
                byDate.set(holiday.date, {
                    date: holiday.date,
                    name: holiday.name,
                    source: holiday.source,
                    blocksAgenda: true,
                });
            }
        }

        return byDate;
    }

    /** Feriado que pede confirmação no dia local do instante, ou null. */
    async findBlockingOn(clinicId: ClinicId, instant: Date): Promise<HolidayOccurrence | null> {
        const {date} = toZonedParts(instant);
        const holidays = await this.blockingByDate(clinicId, date, date);

        return holidays.get(date) ?? null;
    }
}
