import {ArgumentsHost, Catch, ExceptionFilter, HttpException} from '@nestjs/common';
import {HttpAdapterHost} from '@nestjs/core';
import {ExpressAdapter} from '@nestjs/platform-express';
import {ApiProblem, PROBLEM_CONTENT_TYPE, PROBLEM_URI} from '@application/@shared/exception/api-problem.exception';
import {RateLimitException} from '@application/@shared/rate-limit/rate-limit.exception';

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
    constructor(private readonly httpAdapterHost: HttpAdapterHost<ExpressAdapter>) {}

    catch(exception: HttpException, host: ArgumentsHost): void {
        const {httpAdapter} = this.httpAdapterHost;

        const ctx = host.switchToHttp();
        const status = exception.getStatus();
        const errorResponse = exception.getResponse();
        const error: unknown =
            typeof errorResponse === 'object' && errorResponse !== null
                ? Reflect.get(errorResponse, 'error')
                : errorResponse;

        if (exception instanceof RateLimitException) {
            httpAdapter.setHeader(ctx.getResponse(), 'Retry-After', String(exception.retryAfter));
        }

        const title = typeof error === 'string' ? error : exception.message;
        const detail = exception.message;

        const responseBody: ApiProblem = {
            title,
            type: PROBLEM_URI + status,
            detail,
            status,
            instance: httpAdapter.getRequestUrl(ctx.getRequest()),
        };

        httpAdapter.setHeader(ctx.getResponse(), 'Content-Type', PROBLEM_CONTENT_TYPE);
        httpAdapter.reply(ctx.getResponse(), responseBody, status);
    }
}
