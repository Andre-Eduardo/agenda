import {Entity, type AllEntityProps} from '@domain/@shared/entity';
import {EntityId} from '@domain/@shared/entity/id';
import {InvalidInputException} from '@domain/@shared/exceptions';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';

export type CreateClinicHoliday = {
    clinicId: ClinicId;
    /** Data local da clínica (YYYY-MM-DD). */
    date: string;
    name: string;
    blocksAgenda: boolean;
    createdByMemberId: ClinicMemberId;
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Feriado estadual, municipal ou recesso cadastrado pela clínica (F18). Os feriados nacionais são
 * calculados em código (`national-holidays.ts`) e não ficam no banco.
 */
export class ClinicHoliday extends Entity<ClinicHolidayId> {
    clinicId: ClinicId;
    date: string;
    name: string;
    blocksAgenda: boolean;
    createdByMemberId: ClinicMemberId;

    constructor(props: AllEntityProps<ClinicHoliday>) {
        super(props);
        this.clinicId = props.clinicId;
        this.date = props.date;
        this.name = props.name;
        this.blocksAgenda = props.blocksAgenda;
        this.createdByMemberId = props.createdByMemberId;
        this.validate();
    }

    static create(props: CreateClinicHoliday): ClinicHoliday {
        const now = new Date();

        return new ClinicHoliday({
            ...props,
            name: props.name.trim(),
            id: ClinicHolidayId.generate(),
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
        });
    }

    private validate(): void {
        if (!DATE_PATTERN.test(this.date) || Number.isNaN(Date.parse(`${this.date}T00:00:00Z`))) {
            throw new InvalidInputException('clinic_holiday.invalid_date', [{field: 'date', reason: 'YYYY-MM-DD'}]);
        }

        if (this.name.trim().length === 0) {
            throw new InvalidInputException('clinic_holiday.name_required', [{field: 'name', reason: 'required'}]);
        }
    }

    toJSON() {
        return {
            id: this.id.toJSON(),
            clinicId: this.clinicId.toJSON(),
            date: this.date,
            name: this.name,
            blocksAgenda: this.blocksAgenda,
            createdByMemberId: this.createdByMemberId.toJSON(),
            createdAt: this.createdAt.toJSON(),
            updatedAt: this.updatedAt.toJSON(),
            deletedAt: this.deletedAt?.toJSON() ?? null,
        };
    }
}

export class ClinicHolidayId extends EntityId<'ClinicHolidayId'> {
    static from(value: string): ClinicHolidayId {
        return new ClinicHolidayId(value);
    }

    static generate(): ClinicHolidayId {
        return new ClinicHolidayId();
    }
}
