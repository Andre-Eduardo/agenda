import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {assertEntityBelongsToClinic} from '@application/@shared/validators/cross-tenant.validator';
import {PatientAccessChecker} from '@application/clinic-patient-access/services/patient-access-checker.service';
import {PatientFormMeasurementPointDto, PatientFormMeasurementSeriesDto} from '@application/patient-form/dtos';
import {ResourceNotFoundException} from '@domain/@shared/exceptions';
import {FormFieldIndexRepository} from '@domain/form-field-index/form-field-index.repository';
import {PatientId} from '@domain/patient/entities';
import {PatientRepository} from '@domain/patient/patient.repository';

/** `fieldIds`: ids separados por vírgula; vazio devolve todas as séries. */
export type GetPatientFormMeasurementsDto = {patientId: PatientId; fieldIds?: string | null};

/** Limite de valores lidos por consulta: anos de acompanhamento com várias medidas por sessão. */
const MAX_MEASUREMENTS = 5000;

/**
 * Séries numéricas dos formulários concluídos do paciente (EVA, graus da goniometria, MRC por
 * grupo...), para comparar a avaliação inicial com as sessões e a reavaliação (F20).
 */
@Injectable()
export class GetPatientFormMeasurementsService implements ApplicationService<
    GetPatientFormMeasurementsDto,
    PatientFormMeasurementSeriesDto[]
> {
    constructor(
        private readonly formFieldIndexRepository: FormFieldIndexRepository,
        private readonly patientRepository: PatientRepository,
        private readonly patientAccessChecker: PatientAccessChecker
    ) {}

    async execute({
        actor,
        payload,
    }: Command<GetPatientFormMeasurementsDto>): Promise<PatientFormMeasurementSeriesDto[]> {
        const patient = await this.patientRepository.findById(payload.patientId);

        if (patient === null) throw new ResourceNotFoundException('Patient not found.', payload.patientId.toString());

        assertEntityBelongsToClinic(patient.clinicId, actor.clinicId);
        await this.patientAccessChecker.assertCanAccess(actor, payload.patientId, 'read');

        const requested = (payload.fieldIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter((id) => id.length > 0);
        const wanted = requested.length > 0 ? new Set(requested) : null;
        const measurements = await this.formFieldIndexRepository.listPatientMeasurements(
            patient.clinicId,
            payload.patientId,
            MAX_MEASUREMENTS
        );
        const series = new Map<string, {label: string; points: PatientFormMeasurementPointDto[]}>();

        for (const measurement of measurements) {
            if (wanted !== null && !wanted.has(measurement.fieldId)) continue;

            const current = series.get(measurement.fieldId) ?? {
                label: measurement.fieldLabel ?? measurement.fieldId,
                points: [],
            };

            current.points.push(new PatientFormMeasurementPointDto(measurement));
            series.set(measurement.fieldId, current);
        }

        return [...series.entries()].map(
            ([fieldId, {label, points}]) => new PatientFormMeasurementSeriesDto(fieldId, label, points)
        );
    }
}
