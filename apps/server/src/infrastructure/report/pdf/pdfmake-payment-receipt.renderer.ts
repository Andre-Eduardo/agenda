import {Injectable} from '@nestjs/common';
import type {Content, TableCell, TDocumentDefinitions} from 'pdfmake/interfaces';
import PdfPrinter from 'pdfmake/js/Printer';
import {type PaymentReceipt, PaymentReceiptRenderer} from '@application/appointment-payment/receipt';
import {PaymentMethod} from '@domain/appointment-payment/entities';
import {ROBOTO_FONT_FAMILY, robotoFonts, robotoVirtualFs} from './pdfmake-fonts';

const NOOP_URL_RESOLVER = {
    resolve: (): void => undefined,
    resolved: (): Promise<void> => Promise.resolve(),
};

const METHOD_LABELS: Record<PaymentMethod, string> = {
    [PaymentMethod.CASH]: 'Dinheiro',
    [PaymentMethod.PIX]: 'Pix',
    [PaymentMethod.CREDIT_CARD]: 'Cartão de crédito',
    [PaymentMethod.DEBIT_CARD]: 'Cartão de débito',
    [PaymentMethod.BANK_TRANSFER]: 'Transferência',
    [PaymentMethod.INSURANCE]: 'Convênio',
    [PaymentMethod.COURTESY]: 'Cortesia',
    [PaymentMethod.PACKAGE]: 'Pacote de sessões',
    [PaymentMethod.SUBSCRIPTION]: 'Assinatura',
    [PaymentMethod.MIXED]: 'Pagamento dividido',
};

const MUTED = '#6b7280';
const BORDER = '#d1d5db';
const TIME_ZONE = 'America/Sao_Paulo';

const currency = new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL'});
const date = new Intl.DateTimeFormat('pt-BR', {dateStyle: 'short', timeZone: TIME_ZONE});
const dateTime = new Intl.DateTimeFormat('pt-BR', {dateStyle: 'short', timeStyle: 'short', timeZone: TIME_ZONE});

/** Recibo do paciente em PDF (A5, uma página). */
@Injectable()
export class PdfmakePaymentReceiptRenderer extends PaymentReceiptRenderer {
    readonly contentType = 'application/pdf';

    private readonly printer = new PdfPrinter(robotoFonts, robotoVirtualFs, NOOP_URL_RESOLVER);

    async render(receipt: PaymentReceipt): Promise<Buffer> {
        const pdf = await this.printer.createPdfKitDocument(this.definition(receipt));

        return new Promise<Buffer>((resolve, reject) => {
            const chunks: Buffer[] = [];

            pdf.on('data', (chunk: Buffer) => chunks.push(chunk));
            pdf.on('end', () => resolve(Buffer.concat(chunks)));
            pdf.on('error', reject);
            pdf.end();
        });
    }

    private definition(receipt: PaymentReceipt): TDocumentDefinitions {
        const {clinic, patient} = receipt;
        const clinicDetails = [
            clinic.documentId ? `CNPJ/CPF ${clinic.documentId}` : null,
            clinic.address,
            [clinic.phone, clinic.email].filter(Boolean).join(' · ') || null,
        ].filter((line): line is string => line !== null);

        const header: TableCell[] = [
            {text: 'Forma', bold: true},
            {text: 'Data', bold: true},
            {text: 'Valor', bold: true, alignment: 'right'},
        ];
        const rows: TableCell[][] = receipt.lines.map((line) => [
            {text: METHOD_LABELS[line.paymentMethod]},
            {text: dateTime.format(line.receivedAt)},
            {text: currency.format(line.amountBrl), alignment: 'right'},
        ]);
        const lines: Content = {
            table: {widths: ['*', 'auto', 'auto'], headerRows: 1, body: [header, ...rows]},
            layout: {
                hLineColor: () => BORDER,
                vLineWidth: () => 0,
                hLineWidth: (index: number) => (index <= 1 ? 1 : 0.5),
            },
            margin: [0, 8, 0, 0],
        };

        const patientDocument = patient.documentId ? `, CPF ${patient.documentId}` : '';

        return {
            pageSize: 'A5',
            pageMargins: [32, 32, 32, 32],
            info: {title: `Recibo ${receipt.number}`},
            defaultStyle: {font: ROBOTO_FONT_FAMILY, fontSize: 9},
            content: [
                {text: clinic.name, fontSize: 13},
                ...clinicDetails.map((line) => ({text: line, color: MUTED})),
                {
                    canvas: [{type: 'line', x1: 0, y1: 6, x2: 356, y2: 6, lineWidth: 1, lineColor: BORDER}],
                    margin: [0, 0, 0, 10],
                },
                {
                    columns: [
                        {text: 'RECIBO', fontSize: 14},
                        {text: currency.format(receipt.receivedBrl), fontSize: 14, alignment: 'right'},
                    ],
                },
                {text: `Nº ${receipt.number}`, color: MUTED, margin: [0, 2, 0, 12]},
                {
                    text: [
                        'Recebemos de ',
                        {text: patient.name, bold: true},
                        `${patientDocument} a importância de `,
                        {text: currency.format(receipt.receivedBrl), bold: true},
                        ` referente a ${receipt.description}, realizado em ${date.format(receipt.appointmentDate)}`,
                        ` com ${receipt.professionalName}.`,
                    ],
                    lineHeight: 1.3,
                },
                lines,
                {
                    text: `Emitido em ${dateTime.format(receipt.issuedAt)}`,
                    color: MUTED,
                    margin: [0, 16, 0, 40],
                },
                {
                    canvas: [{type: 'line', x1: 80, y1: 0, x2: 276, y2: 0, lineWidth: 0.5, lineColor: MUTED}],
                },
                {text: clinic.name, alignment: 'center', margin: [0, 4, 0, 0]},
            ],
        };
    }
}
