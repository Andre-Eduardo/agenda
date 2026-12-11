import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {PatientFormDto} from '@application/patient-form/dtos';
import {ResourceNotFoundException} from '@domain/@shared/exceptions';
import {PatientFormId} from '@domain/patient-form/entities';
import {PatientFormRepository} from '@domain/patient-form/patient-form.repository';

export type GetPatientFormDto = {patientFormId: PatientFormId};

@Injectable()
export class GetPatientFormService implements ApplicationService<GetPatientFormDto, PatientFormDto> {
    constructor(private readonly patientFormRepository: PatientFormRepository) {}

    async execute({actor, payload}: Command<GetPatientFormDto>): Promise<PatientFormDto> {
        const form = await this.patientFormRepository.findById(payload.patientFormId);

        if (!form || !form.clinicId.equals(actor.clinicId)) {
            throw new ResourceNotFoundException('Patient form not found.', 'PatientForm');
        }

        return new PatientFormDto(form);
    }
}
