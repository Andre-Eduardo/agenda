import {createHash, randomBytes} from 'node:crypto';

export function hashRefreshToken(value: string): string {
    return createHash('sha256').update(value).digest('hex');
}

export function createRefreshToken(): {value: string; hash: string} {
    const value = randomBytes(32).toString('base64url');

    return {value, hash: hashRefreshToken(value)};
}
