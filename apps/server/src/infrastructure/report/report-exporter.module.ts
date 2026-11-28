import {Module} from '@nestjs/common';
import {PaymentReceiptRenderer} from '@application/appointment-payment/receipt';
import {type ReportExporter, ReportExporterResolver} from '@application/report/exporters';
import {RegistryReportExporterResolver} from './@shared/registry-report-exporter.resolver';
import {PdfmakePaymentReceiptRenderer} from './pdf/pdfmake-payment-receipt.renderer';
import {PdfmakeReportExporter} from './pdf/pdfmake-report.exporter';
import {XlsxReportExporter} from './xlsx/xlsx-report.exporter';

@Module({
    providers: [
        PdfmakeReportExporter,
        XlsxReportExporter,
        {
            provide: ReportExporterResolver,
            useFactory: (...exporters: ReportExporter[]) => new RegistryReportExporterResolver(exporters),
            inject: [PdfmakeReportExporter, XlsxReportExporter],
        },
        {provide: PaymentReceiptRenderer, useClass: PdfmakePaymentReceiptRenderer},
    ],
    exports: [ReportExporterResolver, PaymentReceiptRenderer],
})
export class ReportExporterModule {}
