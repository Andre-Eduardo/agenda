import {Module} from '@nestjs/common';
import {HolidayController} from '@application/holiday/controllers/holiday.controller';
import {ClinicHolidayService, HolidayCalendarService} from '@application/holiday/services';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';

@Module({
    imports: [InfrastructureModule],
    controllers: [HolidayController],
    providers: [ClinicHolidayService, HolidayCalendarService],
    exports: [HolidayCalendarService],
})
export class HolidayModule {}
