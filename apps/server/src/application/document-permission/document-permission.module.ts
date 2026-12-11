import {Module} from '@nestjs/common';
import {CrossTenantValidator} from '@application/@shared/validators/cross-tenant.validator';
import {ClinicPatientAccessModule} from '@application/clinic-patient-access/clinic-patient-access.module';
import {DocumentPermissionController} from '@application/document-permission/controllers/document-permission.controller';
import {
    DocumentPermissionCleanupService,
    GrantDocumentPermissionService,
} from '@application/document-permission/services';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';

@Module({
    imports: [InfrastructureModule, ClinicPatientAccessModule],
    controllers: [DocumentPermissionController],
    providers: [GrantDocumentPermissionService, DocumentPermissionCleanupService, CrossTenantValidator],
    exports: [DocumentPermissionCleanupService, CrossTenantValidator],
})
export class DocumentPermissionModule {}
