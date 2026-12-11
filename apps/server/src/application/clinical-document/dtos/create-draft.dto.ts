import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {entityId} from '@application/@shared/validation/schemas';
import {AppointmentId} from '@domain/appointment/entities';
import {ClinicalDocumentType} from '@domain/clinical-document/entities';
import {PatientId} from '@domain/patient/entities';
import {ProfessionalId} from '@domain/professional/entities';

const medicationSchema = z.object({
    name: z.string().min(1),
    dosage: z.string().min(1),
    frequency: z.string().min(1),
    duration: z.string().min(1),
    instructions: z.string().optional(),
});

const prescriptionContentSchema = z.object({
    medications: z.array(medicationSchema).min(1),
    observations: z.string().optional(),
});

const medicalCertificateContentSchema = z.object({
    reason: z.string().min(1),
    daysOff: z.coerce.number().int().positive(),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD'),
    cid: z.string().optional(),
    observations: z.string().optional(),
});

const referralContentSchema = z.object({
    specialty: z.string().min(1),
    reason: z.string().min(1),
    urgency: z.enum(['ROUTINE', 'PRIORITY', 'URGENT']),
    observations: z.string().optional(),
});

const examItemSchema = z.object({
    name: z.string().min(1),
    code: z.string().optional(),
    justification: z.string().optional(),
});

const examRequestContentSchema = z.object({
    exams: z.array(examItemSchema).min(1),
    observations: z.string().optional(),
    priority: z.string().optional(),
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD');

// Psicologia — Resolução CFP nº 06/2019. Todo documento identifica o solicitante e a finalidade.
const psyIdentificationSchema = z.object({
    requester: z.string().min(1),
    purpose: z.string().min(1),
});

const psyDeclarationContentSchema = psyIdentificationSchema.extend({
    attendance: z.string().min(1),
});

const psyCertificateContentSchema = psyIdentificationSchema.extend({
    condition: z.string().min(1),
    daysOff: z.coerce.number().int().positive().optional(),
    startDate: isoDate.optional(),
    cid: z.string().optional(),
});

const psyReportBaseSchema = psyIdentificationSchema.extend({
    demand: z.string().min(1),
    analysis: z.string().min(1),
    conclusion: z.string().min(1),
});

const psyReportContentSchema = psyReportBaseSchema.extend({
    procedure: z.string().min(1),
    references: z.string().optional(),
});

const psyExpertReportContentSchema = psyReportBaseSchema.extend({
    procedure: z.string().min(1),
    references: z.string().min(1),
});

const psyOpinionContentSchema = psyReportBaseSchema.extend({
    references: z.string().min(1),
});

const physioReportContentSchema = z.object({
    purpose: z.string().min(1),
    periodStart: isoDate,
    periodEnd: isoDate,
    sessions: z.coerce.number().int().positive().optional(),
    diagnosis: z.string().min(1),
    treatment: z.string().min(1),
    evolution: z.string().min(1),
    conclusion: z.string().min(1),
});

const physioCertificateContentSchema = z.object({
    purpose: z.string().min(1),
    attendance: z.string().min(1),
});

export const contentJsonSchema = z.discriminatedUnion('__type', [
    prescriptionContentSchema.extend({__type: z.literal('PRESCRIPTION')}),
    prescriptionContentSchema.extend({__type: z.literal('PRESCRIPTION_SPECIAL')}),
    medicalCertificateContentSchema.extend({__type: z.literal('MEDICAL_CERTIFICATE')}),
    referralContentSchema.extend({__type: z.literal('REFERRAL')}),
    examRequestContentSchema.extend({__type: z.literal('EXAM_REQUEST')}),
    psyDeclarationContentSchema.extend({__type: z.literal('PSY_DECLARATION')}),
    psyCertificateContentSchema.extend({__type: z.literal('PSY_CERTIFICATE')}),
    psyReportContentSchema.extend({__type: z.literal('PSY_REPORT')}),
    psyExpertReportContentSchema.extend({__type: z.literal('PSY_EXPERT_REPORT')}),
    psyOpinionContentSchema.extend({__type: z.literal('PSY_OPINION')}),
    physioReportContentSchema.extend({__type: z.literal('PHYSIO_REPORT')}),
    physioCertificateContentSchema.extend({__type: z.literal('PHYSIO_CERTIFICATE')}),
]);

export const createDraftSchema = z.object({
    type: z.nativeEnum(ClinicalDocumentType),
    patientId: entityId(PatientId),
    responsibleProfessionalId: entityId(ProfessionalId),
    contentJson: z.record(z.unknown()),
    appointmentId: entityId(AppointmentId).optional(),
    recordId: z.string().uuid().optional(),
});

export class CreateDraftDto extends createZodDto(createDraftSchema) {}
