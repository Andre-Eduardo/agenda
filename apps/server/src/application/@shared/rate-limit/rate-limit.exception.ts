import {HttpException, HttpStatus} from '@nestjs/common';

export class RateLimitException extends HttpException {
    constructor(readonly retryAfter: number) {
        super(
            {error: 'Too Many Requests', message: `Too many attempts. Try again in ${retryAfter} seconds.`},
            HttpStatus.TOO_MANY_REQUESTS
        );
    }
}
