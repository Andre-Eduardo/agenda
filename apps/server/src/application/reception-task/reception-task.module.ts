import {Module} from '@nestjs/common';
import {AttendanceModule} from '@application/attendance/attendance.module';
import {ReceptionTaskController} from '@application/reception-task/controllers';
import {ReceptionTaskService} from '@application/reception-task/services';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';

@Module({
    imports: [InfrastructureModule, AttendanceModule],
    controllers: [ReceptionTaskController],
    providers: [ReceptionTaskService],
})
export class ReceptionTaskModule {}
