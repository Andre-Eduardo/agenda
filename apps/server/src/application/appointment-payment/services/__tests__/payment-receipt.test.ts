import {standingReceiptLines} from '@application/appointment-payment/services/get-payment-receipt.service';
import {AppointmentPaymentId, PaymentMethod} from '@domain/appointment-payment/entities';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {FinancialAccountId} from '@domain/financial-account/entities';
import {FinancialEntry} from '@domain/financial-entry/entities';
import {PdfmakePaymentReceiptRenderer} from '@infrastructure/report/pdf/pdfmake-payment-receipt.renderer';

describe('payment receipt', () => {
    const memberId = ClinicMemberId.generate();
    const account = FinancialAccountId.generate();

    function entryWith(...cents: number[]): FinancialEntry {
        const entry = FinancialEntry.openAppointmentReceivable({
            clinicId: ClinicId.generate(),
            appointmentPaymentId: AppointmentPaymentId.generate(),
            amountCents: 20000,
            competencyDate: new Date('2026-11-27T12:00:00.000Z'),
            createdByMemberId: memberId,
        });

        entry.receive(
            cents.map((amountCents) => ({accountId: account, paymentMethod: PaymentMethod.PIX, amountCents})),
            memberId
        );

        return entry;
    }

    it('lists each receipt that still stands', () => {
        expect(standingReceiptLines(entryWith(12000, 3000))).toEqual([
            expect.objectContaining({paymentMethod: PaymentMethod.PIX, amountBrl: 120}),
            expect.objectContaining({paymentMethod: PaymentMethod.PIX, amountBrl: 30}),
        ]);
    });

    it('leaves out receipts that were refunded', () => {
        const entry = entryWith(12000);

        entry.refundAll('Paciente desistiu', memberId);

        expect(standingReceiptLines(entry)).toEqual([]);
    });

    it('renders a PDF', async () => {
        const renderer = new PdfmakePaymentReceiptRenderer();
        const pdf = await renderer.render({
            number: 'AB12CD34',
            issuedAt: new Date('2026-11-28T12:00:00.000Z'),
            clinic: {name: 'Clínica Teste', documentId: null, address: 'Rua A, 10', phone: null, email: null},
            patient: {name: 'Maria Souza', documentId: '333.444.555-66'},
            professionalName: 'Dra. Ana',
            appointmentDate: new Date('2026-11-28T09:00:00.000Z'),
            description: 'Consulta',
            receivedBrl: 150,
            lines: [
                {paymentMethod: PaymentMethod.PIX, amountBrl: 150, receivedAt: new Date('2026-11-28T10:00:00.000Z')},
            ],
        });

        expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
    });
});
