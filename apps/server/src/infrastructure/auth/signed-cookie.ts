import type {Request} from 'express';

export function readSignedCookie(request: Request, name: string): string | undefined {
    const {signedCookies}: {signedCookies: unknown} = request;

    if (typeof signedCookies !== 'object' || signedCookies === null) return undefined;

    const value: unknown = Reflect.get(signedCookies, name);

    return typeof value === 'string' && value !== '' ? value : undefined;
}
