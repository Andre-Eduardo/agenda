import type {User} from '@domain/user/entities';
import {type TokenProvider, TokenScope} from '@domain/user/token';
import type {EnvConfigService} from '@infrastructure/config';

export const PASSWORD_FINGERPRINT_CLAIM = 'pwd';

export async function issuePasswordResetUrl(
    user: User,
    tokenProvider: TokenProvider,
    {tokenExpiration, webAppUrl}: EnvConfigService['passwordReset']
): Promise<string> {
    const token = await tokenProvider.issue(user.id, {
        scope: [TokenScope.RECOVERY],
        expiration: tokenExpiration,
        metadata: {[PASSWORD_FINGERPRINT_CLAIM]: user.password.fingerprint()},
    });
    const url = new URL('/auth/reset-password', webAppUrl);

    url.searchParams.set('token', token.toString());

    return url.toString();
}
