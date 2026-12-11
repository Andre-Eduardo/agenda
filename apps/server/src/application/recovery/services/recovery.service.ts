import {Inject, Injectable} from '@nestjs/common';
import {AttendanceScope} from '@application/attendance/services/attendance-scope.service';
import {
    type ListRecoveryDto,
    type RecordRecoveryActionDto,
    RecoveryActionDto,
    RecoveryItemDto,
    RecoveryQueueListDto,
    RecoverySummaryDto,
    type SendRecoveryMessageDto,
} from '@application/recovery/dtos';
import type {Actor} from '@domain/@shared/actor';
import {PreconditionException, ResourceNotFoundException} from '@domain/@shared/exceptions';
import {toEnum} from '@domain/@shared/utils';
import {ReminderChannel} from '@domain/appointment-reminder/entities';
import {AppointmentRepository} from '@domain/appointment/appointment.repository';
import type {AppointmentId} from '@domain/appointment/entities';
import type {NotificationProvider, NotificationResult} from '@domain/notification/ports/notification-provider.port';
import {optedOutChannels} from '@domain/patient-communication-preference/communication-preferences';
import {WHATSAPP_OPT_OUT_FOOTER} from '@domain/patient-communication-preference/opt-out-keywords';
import {PatientCommunicationPreferenceRepository} from '@domain/patient-communication-preference/patient-communication-preference.repository';
import type {PatientId} from '@domain/patient/entities';
import {PatientRepository} from '@domain/patient/patient.repository';
import {
    RecoveryAction,
    RecoveryActionStatus,
    RecoveryChannel,
    RECOVERY_NOTE_MAX_LENGTH,
} from '@domain/recovery/entities';
import {recoveryMessage} from '@domain/recovery/recovery-messages';
import {recoveryWindows} from '@domain/recovery/recovery-windows';
import {type RecoveryItem, RecoveryRepository} from '@domain/recovery/recovery.repository';
import {NOTIFICATION_PROVIDERS} from '@infrastructure/notification/notification-provider.token';

const EMPTY_SUMMARY = {
    NO_SHOW: {count: 0, valueCents: 0},
    OVERDUE_RETURN: {count: 0, valueCents: 0},
    UNCONFIRMED: {count: 0, valueCents: 0},
};

/**
 * Filas de recuperação (F10): quem faltou e não remarcou, quem passou do prazo de retorno e quem
 * tem consulta próxima sem confirmação. A recepção vê só as agendas que opera, envia a mensagem
 * pronta pelo provider do canal (respeitando a recusa do paciente) e registra cada contato.
 */
@Injectable()
export class RecoveryService {
    constructor(
        private readonly recovery: RecoveryRepository,
        private readonly patients: PatientRepository,
        private readonly appointments: AppointmentRepository,
        private readonly preferences: PatientCommunicationPreferenceRepository,
        private readonly scope: AttendanceScope,
        @Inject(NOTIFICATION_PROVIDERS) private readonly providers: NotificationProvider[]
    ) {}

    async list(actor: Actor, {queue, limit}: ListRecoveryDto, now: Date = new Date()): Promise<RecoveryQueueListDto> {
        const agendas = await this.scope.operableAgendas(actor);

        if (agendas !== null && agendas.length === 0) return new RecoveryQueueListDto(queue, 0, 0, []);

        const windows = recoveryWindows(now);
        const {total, valueCents, items} = await this.recovery.list(actor.clinicId, queue, agendas, windows, limit);

        return new RecoveryQueueListDto(
            queue,
            total,
            valueCents,
            items.map((item) => new RecoveryItemDto(item, this.suggestedMessage(item, windows.timeZone)))
        );
    }

    async summary(actor: Actor, now: Date = new Date()): Promise<RecoverySummaryDto> {
        const agendas = await this.scope.operableAgendas(actor);

        if (agendas !== null && agendas.length === 0) return new RecoverySummaryDto(EMPTY_SUMMARY);

        return new RecoverySummaryDto(await this.recovery.summary(actor.clinicId, agendas, recoveryWindows(now)));
    }

    async record(actor: Actor, payload: RecordRecoveryActionDto, now: Date = new Date()): Promise<RecoveryActionDto> {
        const appointmentId = payload.appointmentId ?? null;

        await this.assertPatientAndAppointment(actor, payload.patientId, appointmentId);

        const action = RecoveryAction.create(
            {
                clinicId: actor.clinicId,
                patientId: payload.patientId,
                appointmentId,
                queue: payload.queue,
                status: payload.status,
                channel: payload.channel,
                note: payload.note,
                memberId: actor.clinicMemberId,
            },
            now
        );

        await this.recovery.saveAction(action);

        return new RecoveryActionDto(action);
    }

    async sendMessage(
        actor: Actor,
        patientId: PatientId,
        payload: SendRecoveryMessageDto,
        now: Date = new Date()
    ): Promise<RecoveryActionDto> {
        const windows = recoveryWindows(now);
        const item = await this.recovery.findItem(
            actor.clinicId,
            payload.queue,
            patientId,
            payload.appointmentId ?? null,
            windows
        );

        if (item === null) throw new PreconditionException('recovery.not_in_queue');

        if (item.attendedByMemberId !== null) await this.scope.assertCanOperate(actor, item.attendedByMemberId);

        const channel = toEnum(ReminderChannel, payload.channel);
        const history = await this.preferences.findHistory(actor.clinicId, patientId);

        if (optedOutChannels(history).has(channel)) throw new PreconditionException('recovery.opted_out');

        const to = channel === ReminderChannel.EMAIL ? item.patientEmail : item.patientPhone;

        if (to === null || to.trim() === '') throw new PreconditionException('recovery.no_contact');

        const provider = this.providers.find((candidate) => candidate.channel === channel);

        if (provider === undefined) throw new PreconditionException('recovery.channel_unavailable');

        const text = payload.message ?? this.suggestedMessage(item, windows.timeZone);
        const result = await this.send(provider, {
            clinicId: actor.clinicId,
            to,
            subject: 'Mensagem da clínica',
            message: channel === ReminderChannel.WHATSAPP ? `${text}\n\n${WHATSAPP_OPT_OUT_FOOTER}` : text,
            metadata: {patientId: patientId.toString(), recoveryQueue: payload.queue},
        });

        if (!result.success) throw new PreconditionException('recovery.send_failed');

        const action = RecoveryAction.create(
            {
                clinicId: actor.clinicId,
                patientId,
                appointmentId: item.appointmentId,
                queue: payload.queue,
                status: RecoveryActionStatus.CONTACTED,
                channel: toEnum(RecoveryChannel, payload.channel),
                note: text.slice(0, RECOVERY_NOTE_MAX_LENGTH),
                memberId: actor.clinicMemberId,
            },
            now
        );

        await this.recovery.saveAction(action);

        return new RecoveryActionDto(action);
    }

    private suggestedMessage(item: RecoveryItem, timeZone: string): string {
        return recoveryMessage(item.queue, item.patientName, item.referenceAt, timeZone);
    }

    private async assertPatientAndAppointment(
        actor: Actor,
        patientId: PatientId,
        appointmentId: AppointmentId | null
    ): Promise<void> {
        const patient = await this.patients.findById(patientId, actor.clinicId);

        if (patient === null) throw new ResourceNotFoundException('patient.not_found', patientId.toString());

        if (appointmentId === null) return;

        const appointment = await this.appointments.findById(appointmentId);

        if (
            appointment === null ||
            !appointment.clinicId.equals(actor.clinicId) ||
            !appointment.patientId.equals(patientId)
        ) {
            throw new ResourceNotFoundException('appointment.not_found', appointmentId.toString());
        }

        await this.scope.assertCanOperate(actor, appointment.attendedByMemberId);
    }

    /** Providers não deveriam lançar, mas um defeito vira falha de envio. */
    private async send(
        provider: NotificationProvider,
        payload: Parameters<NotificationProvider['send']>[0]
    ): Promise<NotificationResult> {
        try {
            return await provider.send(payload);
        } catch (error) {
            return {success: false, error: error instanceof Error ? error.message : 'Provider failed to send'};
        }
    }
}
