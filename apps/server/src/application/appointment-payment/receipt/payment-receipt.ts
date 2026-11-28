import type {PaymentMethod} from '@domain/appointment-payment/entities';

export type PaymentReceiptLine = {
    paymentMethod: PaymentMethod;
    amountBrl: number;
    receivedAt: Date;
};

/** Everything a patient receipt shows. Amounts are in BRL with two decimals. */
export type PaymentReceipt = {
    number: string;
    issuedAt: Date;
    clinic: {
        name: string;
        documentId: string | null;
        address: string | null;
        phone: string | null;
        email: string | null;
    };
    patient: {name: string; documentId: string | null};
    professionalName: string;
    appointmentDate: Date;
    description: string;
    receivedBrl: number;
    lines: PaymentReceiptLine[];
};

/** Turns a receipt into a printable document (PDF). */
export abstract class PaymentReceiptRenderer {
    abstract readonly contentType: string;

    abstract render(receipt: PaymentReceipt): Promise<Buffer>;
}
