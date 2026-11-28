import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import type {PaymentReceipt, PaymentReceiptLine} from '@application/appointment-payment/receipt';
import {PaymentReceiptRenderer} from '@application/appointment-payment/receipt';
import {loadAppointmentPayment} from '@application/appointment-payment/services/load-appointment-payment';
import {PreconditionException} from '@domain/@shared/exceptions';
import {AppointmentPaymentRepository} from '@domain/appointment-payment/appointment-payment.repository';
import {AppointmentRepository} from '@domain/appointment/appointment.repository';
import type {AppointmentId} from '@domain/appointment/entities';
import {AccountMovementDirection} from '@domain/financial-entry/entities';
import type {FinancialEntry} from '@domain/financial-entry/entities';
import {AppointmentLedger} from '@domain/financial-entry/services';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

export type GetPaymentReceiptCommand = {appointmentId: AppointmentId};

export type PaymentReceiptFile = {fileName: string; contentType: string; content: Buffer};

export const PaymentReceiptExceptions = {
    unavailable: 'appointment_payment.receipt_unavailable',
} as const;

/** Lines that still stand: each receipt net of the refunds that point to it. */
export function standingReceiptLines(entry: FinancialEntry): PaymentReceiptLine[] {
    return entry.movements
        .filter((movement) => movement.direction === AccountMovementDirection.IN)
        .map((movement) => {
            const refunded = entry.movements
                .filter(
                    (other) =>
                        other.direction === AccountMovementDirection.OUT &&
                        other.reversesMovementId?.equals(movement.id) === true
                )
                .reduce((sum, other) => sum + other.amountCents, 0);

            return {
                paymentMethod: movement.paymentMethod,
                amountBrl: (movement.amountCents - refunded) / 100,
                receivedAt: movement.movedAt,
            };
        })
        .filter((line) => line.amountBrl > 0);
}

function joinAddress(parts: Array<string | null>): string | null {
    const text = parts.filter((part): part is string => part !== null && part.trim() !== '').join(', ');

    return text === '' ? null : text;
}

/** Recibo em PDF do que o paciente efetivamente pagou pela consulta. */
@Injectable()
export class GetPaymentReceiptService implements ApplicationService<GetPaymentReceiptCommand, PaymentReceiptFile> {
    constructor(
        private readonly appointmentRepository: AppointmentRepository,
        private readonly appointmentPaymentRepository: AppointmentPaymentRepository,
        private readonly appointmentLedger: AppointmentLedger,
        private readonly renderer: PaymentReceiptRenderer,
        private readonly prismaProvider: PrismaProvider
    ) {}

    async execute({actor, payload}: Command<GetPaymentReceiptCommand>): Promise<PaymentReceiptFile> {
        const {appointment, payment} = await loadAppointmentPayment(
            {appointments: this.appointmentRepository, payments: this.appointmentPaymentRepository},
            actor,
            payload.appointmentId
        );
        const entry = await this.appointmentLedger.find(payment);
        const lines = entry === null ? [] : standingReceiptLines(entry);

        if (entry === null || lines.length === 0) {
            throw new PreconditionException(PaymentReceiptExceptions.unavailable);
        }

        const details = await this.prismaProvider.client.appointment.findUniqueOrThrow({
            where: {id: appointment.id.toString()},
            select: {
                procedureName: true,
                attendedBy: {select: {displayName: true, user: {select: {name: true}}}},
                patient: {select: {documentId: true, person: {select: {name: true}}}},
                clinic: {
                    select: {
                        name: true,
                        documentId: true,
                        phone: true,
                        email: true,
                        street: true,
                        number: true,
                        neighborhood: true,
                        city: true,
                        state: true,
                    },
                },
            },
        });
        const {clinic} = details;
        const number = payment.id.toString().slice(-8).toUpperCase();

        const receipt: PaymentReceipt = {
            number,
            issuedAt: new Date(),
            clinic: {
                name: clinic.name,
                documentId: clinic.documentId,
                address: joinAddress([
                    joinAddress([clinic.street, clinic.number]),
                    clinic.neighborhood,
                    joinAddress([clinic.city, clinic.state]),
                ]),
                phone: clinic.phone,
                email: clinic.email,
            },
            patient: {name: details.patient.person.name, documentId: details.patient.documentId},
            professionalName: details.attendedBy.displayName ?? details.attendedBy.user.name,
            appointmentDate: appointment.startAt,
            description: details.procedureName ?? 'atendimento',
            receivedBrl: entry.receivedCents() / 100,
            lines,
        };

        return {
            fileName: `recibo-${number}.pdf`,
            contentType: this.renderer.contentType,
            content: await this.renderer.render(receipt),
        };
    }
}
