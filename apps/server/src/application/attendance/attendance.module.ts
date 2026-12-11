import {Module} from '@nestjs/common';
import {AttendanceController} from '@application/attendance/controllers';
import {AttendanceScope, AttendanceService} from '@application/attendance/services';
import {ReceptionTaskGenerator} from '@application/reception-task/services/reception-task-generator.service';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';

@Module({
    imports: [InfrastructureModule],
    controllers: [AttendanceController],
    providers: [AttendanceService, AttendanceScope, ReceptionTaskGenerator],
    exports: [AttendanceScope, ReceptionTaskGenerator],
})
export class AttendanceModule {}
