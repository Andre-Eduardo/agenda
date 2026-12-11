import type {ClinicId} from '@domain/clinic/entities';
import type {FormFieldIndex, FormFieldIndexId} from '@domain/form-field-index/entities';
import type {AiSpecialtyGroup} from '@domain/form-template/entities';
import type {PatientFormId} from '@domain/patient-form/entities';
import type {PatientId} from '@domain/patient/entities';

export type FormFieldIndexFilter = {
    /** Sempre informado nas buscas vindas da API: restringe aos formulários da clínica. */
    clinicId?: ClinicId;
    patientId?: PatientId;
    patientFormId?: PatientFormId;
    fieldId?: string;
    specialtyGroup?: AiSpecialtyGroup;
};

/** Valor numérico indexado de um formulário concluído, com a data e o modelo de origem (F20). */
export type PatientFormMeasurement = {
    patientFormId: string;
    templateId: string;
    templateName: string;
    completedAt: Date;
    fieldId: string;
    fieldLabel: string | null;
    value: number;
};

export interface FormFieldIndexRepository {
    findById(id: FormFieldIndexId): Promise<FormFieldIndex | null>;
    findByPatientFormAndField(patientFormId: PatientFormId, fieldId: string): Promise<FormFieldIndex | null>;
    listByPatientForm(patientFormId: PatientFormId): Promise<FormFieldIndex[]>;
    search(filter: FormFieldIndexFilter): Promise<FormFieldIndex[]>;
    saveMany(entries: FormFieldIndex[]): Promise<void>;
    deleteByPatientForm(patientFormId: PatientFormId): Promise<void>;
    /** Valores numéricos dos formulários concluídos do paciente, do mais antigo ao mais novo. */
    listPatientMeasurements(clinicId: ClinicId, patientId: PatientId, limit: number): Promise<PatientFormMeasurement[]>;
}

export abstract class FormFieldIndexRepository {}
