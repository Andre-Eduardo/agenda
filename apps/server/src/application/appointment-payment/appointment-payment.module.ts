import {Module} from '@nestjs/common';
import {AppointmentPaymentController} from '@application/appointment-payment/controllers/appointment-payment.controller';
import {
    GetPaymentByAppointmentService,
    GetPaymentLedgerService,
    GetPaymentReceiptService,
    ReceivePaymentService,
    RefundPaymentService,
    RegisterPaymentService,
    UpdatePaymentStatusService,
} from '@application/appointment-payment/services';
import {LEDGER_PROVIDERS} from '@application/financial-account/ledger.providers';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';
import {ReportExporterModule} from '@infrastructure/report/report-exporter.module';

@Module({
    imports: [InfrastructureModule, ReportExporterModule],
    controllers: [AppointmentPaymentController],
    providers: [
        ...LEDGER_PROVIDERS,
        RegisterPaymentService,
        UpdatePaymentStatusService,
        GetPaymentByAppointmentService,
        GetPaymentLedgerService,
        GetPaymentReceiptService,
        ReceivePaymentService,
        RefundPaymentService,
    ],
})
export class AppointmentPaymentModule {}
