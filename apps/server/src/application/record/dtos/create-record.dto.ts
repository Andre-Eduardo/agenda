import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {datetime, entityId} from '@application/@shared/validation/schemas';
import {AppointmentId} from '@domain/appointment/entities';
import {PatientId} from '@domain/patient/entities';
import {ProfessionalId} from '@domain/professional/entities';
import {
    EvolutionTemplateType,
    AttendanceType,
    ClinicalStatusTag,
    ConductTag,
    RecordConfidentiality,
    RecordKind,
    RecordSource,
} from '@domain/record/entities';

const fileSchema = z.object({
    fileName: z.string().min(1).openapi({example: 'exam.pdf'}),
    url: z.string().url().openapi({example: 'https://storage.example.com/exam.pdf'}),
    description: z.string().openapi({example: 'Blood test results'}),
});

export const createRecordSchema = z
    .object({
        patientId: entityId(PatientId),
        /** Professional clinically responsible (≠ whoever typed the record). */
        responsibleProfessionalId: entityId(ProfessionalId).optional().openapi({
            description:
                'Clinically responsible professional. Defaults to the appointment’s attending professional when omitted.',
        }),
        // Legacy free text — now optional
        description: z.string().min(1).optional().openapi({example: 'General clinical note'}),
        files: z.array(fileSchema).default([]),
        // Evolution structured fields
        title: z.string().max(255).optional().openapi({example: 'Follow-up consultation'}),
        templateType: z.nativeEnum(EvolutionTemplateType).optional(),
        attendanceType: z.nativeEnum(AttendanceType).optional(),
        recordKind: z.nativeEnum(RecordKind).optional().openapi({
            description: "Record kind; must be one of the responsible professional's profile kinds",
        }),
        confidentiality: z.nativeEnum(RecordConfidentiality).optional().openapi({
            description:
                'AUTHOR_ONLY keeps the record readable only by its author. Professions confidential by default (psychology) always create AUTHOR_ONLY.',
        }),
        clinicalStatus: z.nativeEnum(ClinicalStatusTag).optional(),
        conductTags: z.array(z.nativeEnum(ConductTag)).optional().default([]),
        subjective: z.string().optional().openapi({example: 'Patient reports persistent headache for 3 days'}),
        objective: z.string().optional().openapi({example: 'BP 120/80, no fever'}),
        assessment: z.string().optional().openapi({example: 'Tension headache, likely stress-related'}),
        plan: z.string().optional().openapi({example: 'Analgesics as needed, return in 7 days if unresolved'}),
        freeNotes: z.string().optional().openapi({example: 'Patient was anxious during the visit'}),
        eventDate: datetime.optional(),
        appointmentId: entityId(AppointmentId).optional(),
        source: z.nativeEnum(RecordSource).optional(),
        importedDocumentId: z.string().uuid().optional(),
        wasHumanEdited: z.boolean().optional(),
    })
    .refine(({appointmentId, responsibleProfessionalId}) => !!(appointmentId ?? responsibleProfessionalId), {
        path: ['responsibleProfessionalId'],
        message: 'The responsible professional is required without a linked appointment.',
    });

export class CreateRecordDto extends createZodDto(createRecordSchema) {}
