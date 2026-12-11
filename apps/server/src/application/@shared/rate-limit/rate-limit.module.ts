import {Module} from '@nestjs/common';
import {InMemoryRateLimitStore} from '@application/@shared/rate-limit/rate-limit.store';

@Module({
    providers: [InMemoryRateLimitStore],
    exports: [InMemoryRateLimitStore],
})
export class RateLimitModule {}
