import {Module} from '@nestjs/common';
import {PatientPackageController} from '@application/patient-package/controllers/patient-package.controller';
import {ExpirePatientPackagesJob} from '@application/patient-package/jobs/expire-patient-packages.job';
import {
    GetPatientPackageCreditHistoryService,
    GetPatientPackagesService,
    SellPatientPackageService,
} from '@application/patient-package/services';
import {LEDGER_PROVIDERS} from '@application/financial-account/ledger.providers';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';

@Module({
    imports: [InfrastructureModule],
    controllers: [PatientPackageController],
    providers: [
        ...LEDGER_PROVIDERS,
        GetPatientPackagesService,
        SellPatientPackageService,
        GetPatientPackageCreditHistoryService,
        ExpirePatientPackagesJob,
    ],
})
export class PatientPackageModule {}
