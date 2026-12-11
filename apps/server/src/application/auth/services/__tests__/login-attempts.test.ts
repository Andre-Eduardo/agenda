import {ConfigService} from '@nestjs/config';
import {RateLimitException} from '@application/@shared/rate-limit/rate-limit.exception';
import {InMemoryRateLimitStore} from '@application/@shared/rate-limit/rate-limit.store';
import {Username} from '@domain/user/value-objects';
import {EnvConfigService} from '@infrastructure/config';
import {LoginAttempts} from '../login-attempts';

describe('LoginAttempts', () => {
    const username = Username.create('johndoe');
    const ip = '127.0.0.1';
    const credentialVersion = 'current-password';

    function setup() {
        const config = new EnvConfigService(new ConfigService({http: {rateLimitEnabled: true}}));

        return new LoginAttempts(new InMemoryRateLimitStore(), config);
    }

    beforeEach(() => jest.useFakeTimers({now: new Date('2026-12-10T10:00:00Z')}));
    afterEach(() => jest.useRealTimers());

    it('blocks only the username and IP for 15 minutes after the fifth failure', () => {
        const attempts = setup();

        for (let failure = 0; failure < 4; failure++) {
            attempts.recordFailure(username, ip, credentialVersion);
        }

        expect(() => attempts.checkPair(username, ip, credentialVersion)).not.toThrow();
        jest.advanceTimersByTime(60_000);
        attempts.recordFailure(username, ip, credentialVersion);

        expect(() => attempts.checkPair(Username.create('JOHNDOE'), ip, credentialVersion)).toThrow(RateLimitException);
        expect(() => attempts.checkPair(username, '127.0.0.2', credentialVersion)).not.toThrow();
        expect(() => attempts.checkPair(username, ip, 'new-password')).not.toThrow();

        jest.advanceTimersByTime(15 * 60_000 - 1);
        expect(() => attempts.checkPair(username, ip, credentialVersion)).toThrow(RateLimitException);
        jest.advanceTimersByTime(1);
        expect(() => attempts.checkPair(username, ip, credentialVersion)).not.toThrow();
    });

    it('requires a reset after 100 failures across IPs within a rolling hour', () => {
        const attempts = setup();

        expect(attempts.recordFailure(username, ip, credentialVersion)).toBe(false);
        jest.advanceTimersByTime(50 * 60_000);

        for (let failure = 0; failure < 98; failure++) {
            expect(attempts.recordFailure(username, `192.0.2.${failure + 1}`, credentialVersion)).toBe(false);
        }

        jest.advanceTimersByTime(20 * 60_000);
        expect(attempts.recordFailure(username, '192.0.2.99', credentialVersion)).toBe(false);
        expect(attempts.recordFailure(username, '192.0.2.100', credentialVersion)).toBe(true);
    });
});
