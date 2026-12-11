import {Injectable} from '@nestjs/common';
import {RateLimitException} from '@application/@shared/rate-limit/rate-limit.exception';
import {InMemoryRateLimitStore} from '@application/@shared/rate-limit/rate-limit.store';
import type {Username} from '@domain/user/value-objects';
import {EnvConfigService} from '@infrastructure/config';

const PAIR_WINDOW_MS = 15 * 60 * 1000;
const USERNAME_WINDOW_MS = 60 * 60 * 1000;

@Injectable()
export class LoginAttempts {
    constructor(
        private readonly store: InMemoryRateLimitStore,
        private readonly config: EnvConfigService
    ) {}

    checkPair(username: Username, ip: string, credentialVersion?: string): void {
        if (!this.config.http.rateLimitEnabled) return;

        const now = Date.now();
        const resetAt = this.store.read(this.key('blocked', username, ip, credentialVersion), now)?.resetAt;

        if (resetAt !== undefined) throw new RateLimitException(Math.ceil((resetAt - now) / 1000));
    }

    recordFailure(username: Username, ip: string, credentialVersion?: string): boolean {
        if (!this.config.http.rateLimitEnabled) return false;

        const now = Date.now();
        const key = this.key('failures', username, ip, credentialVersion);
        const count = this.store.hitSliding(key, PAIR_WINDOW_MS, now);

        if (count === 5) {
            this.store.hit(this.key('blocked', username, ip, credentialVersion), PAIR_WINDOW_MS, now);
            this.store.delete(key);
        }

        return (
            credentialVersion !== undefined &&
            this.store.hitSliding(this.key('account', username, '', credentialVersion), USERNAME_WINDOW_MS, now) >= 100
        );
    }

    clearPair(username: Username, ip: string, credentialVersion: string): void {
        this.store.delete(this.key('failures', username, ip, credentialVersion));
    }

    private key(kind: string, username: Username, ip: string, credentialVersion?: string): string {
        return `sign-in:${kind}:${username.toString().toLowerCase()}:${credentialVersion ?? ''}:${ip}`;
    }
}
