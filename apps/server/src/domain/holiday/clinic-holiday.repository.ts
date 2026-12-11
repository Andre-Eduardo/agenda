import type {ClinicId} from '@domain/clinic/entities';
import type {ClinicHoliday, ClinicHolidayId} from '@domain/holiday/entities';

export interface ClinicHolidayRepository {
    findById(clinicId: ClinicId, id: ClinicHolidayId): Promise<ClinicHoliday | null>;

    /** Feriados da clínica entre duas datas locais (YYYY-MM-DD, inclusive), em ordem de data. */
    listBetween(clinicId: ClinicId, from: string, to: string): Promise<ClinicHoliday[]>;

    save(holiday: ClinicHoliday): Promise<void>;

    delete(id: ClinicHolidayId): Promise<void>;
}

export abstract class ClinicHolidayRepository {}
