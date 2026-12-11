import {Module} from '@nestjs/common';
import {ProfessionProfileController} from '@application/professional-profile/controllers/profession-profile.controller';
import {GetMemberProfessionProfileService} from '@application/professional-profile/services';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';

@Module({
    imports: [InfrastructureModule],
    controllers: [ProfessionProfileController],
    providers: [GetMemberProfessionProfileService],
})
export class ProfessionalProfileModule {}
