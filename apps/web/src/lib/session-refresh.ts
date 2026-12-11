import {AXIOS_INSTANCE, refreshSession} from '@agenda-app/client';
import {isAxiosError, type InternalAxiosRequestConfig} from 'axios';

type SessionRequest = InternalAxiosRequestConfig & {
    refreshVersion?: number;
    retriedAfterRefresh?: boolean;
};

const PUBLIC_ENDPOINTS = new Set([
    '/api/v1/auth/refresh',
    '/api/v1/auth/sign-in',
    '/api/v1/auth/password-reset/request',
    '/api/v1/auth/password-reset/confirm',
    '/api/v1/user/sign-up',
    '/api/v1/onboarding/solo',
]);

export function installSessionRefresh(onExpired: () => void) {
    let version = 0;
    let pending: Promise<void> | undefined;
    let expired = false;

    const expire = () => {
        if (expired) return;
        expired = true;
        onExpired();
    };

    const refresh = async () => {
        const rotate = async () => {
            await refreshSession();
            version += 1;
        };

        // Serialize across tabs using the same cookie jar when Web Locks is available.
        if (globalThis.navigator?.locks) {
            await navigator.locks.request('agenda-auth-refresh', rotate);
        } else {
            await rotate();
        }
    };

    const outgoing = AXIOS_INSTANCE.interceptors.request.use((request: SessionRequest) => {
        request.refreshVersion = version;

        return request;
    });

    const incoming = AXIOS_INSTANCE.interceptors.response.use(undefined, async (error: unknown) => {
        if (!isAxiosError(error) || error.response?.status !== 401) throw error;

        const request: SessionRequest | undefined = error.config;

        if (request?.url === undefined || PUBLIC_ENDPOINTS.has(request.url)) throw error;

        if (request.retriedAfterRefresh) {
            expire();
            throw error;
        }

        try {
            if (expired) throw error;

            if (request.refreshVersion === version) {
                pending ??= refresh().finally(() => {
                    pending = undefined;
                });
                await pending;
            }
        } catch {
            expire();
            throw error;
        }

        request.retriedAfterRefresh = true;

        return AXIOS_INSTANCE(request);
    });

    return () => {
        AXIOS_INSTANCE.interceptors.request.eject(outgoing);
        AXIOS_INSTANCE.interceptors.response.eject(incoming);
    };
}
