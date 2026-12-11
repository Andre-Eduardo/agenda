import {AXIOS_INSTANCE, refreshSession} from '@agenda-app/client';
import {AxiosError, type AxiosResponse, type InternalAxiosRequestConfig} from 'axios';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {installSessionRefresh} from './session-refresh';

vi.mock('@agenda-app/client', async () => {
    const {default: axios} = await import('axios');

    return {
        AXIOS_INSTANCE: axios.create(),
        refreshSession: vi.fn<() => Promise<void>>(),
    };
});

function respond(config: InternalAxiosRequestConfig, status: number): Promise<AxiosResponse> {
    const response = {data: null, status, statusText: String(status), headers: {}, config};

    if (status === 401) {
        return Promise.reject(new AxiosError('Unauthorized', undefined, config, undefined, response));
    }

    return Promise.resolve(response);
}

describe('session refresh interceptor', () => {
    const onExpired = vi.fn();
    const refresh = vi.mocked(refreshSession);
    let dispose: () => void;

    beforeEach(() => {
        vi.resetAllMocks();
        dispose = installSessionRefresh(onExpired);
    });

    afterEach(() => dispose());

    it('shares a single refresh between concurrent requests and retries both', async () => {
        let renewed = false;

        AXIOS_INSTANCE.defaults.adapter = (config) => respond(config, renewed ? 200 : 401);
        refresh.mockImplementation(() => {
            renewed = true;

            return Promise.resolve();
        });

        const requests = await Promise.all([
            AXIOS_INSTANCE.get('/api/v1/user/me'),
            AXIOS_INSTANCE.get('/api/v1/clinics'),
        ]);

        expect(requests.map(({status}) => status)).toEqual([200, 200]);
        expect(refresh).toHaveBeenCalledTimes(1);
        expect(onExpired).not.toHaveBeenCalled();
    });

    it('reports expiry once if the retry is still unauthorized', async () => {
        AXIOS_INSTANCE.defaults.adapter = (config) => respond(config, 401);
        refresh.mockResolvedValue(undefined);

        await expect(AXIOS_INSTANCE.get('/api/v1/user/me')).rejects.toMatchObject({status: 401});

        expect(refresh).toHaveBeenCalledTimes(1);
        expect(onExpired).toHaveBeenCalledTimes(1);
    });

    it('reports expiry if the refresh itself fails', async () => {
        const adapter = vi.fn((config: InternalAxiosRequestConfig) => respond(config, 401));

        AXIOS_INSTANCE.defaults.adapter = adapter;
        refresh.mockRejectedValue(new Error('Refresh rejected'));

        await expect(AXIOS_INSTANCE.get('/api/v1/user/me')).rejects.toMatchObject({status: 401});

        expect(adapter).toHaveBeenCalledTimes(1);
        expect(refresh).toHaveBeenCalledTimes(1);
        expect(onExpired).toHaveBeenCalledTimes(1);
    });

    it('leaves sign-in errors with the sign-in form', async () => {
        AXIOS_INSTANCE.defaults.adapter = (config) => respond(config, 401);

        await expect(AXIOS_INSTANCE.post('/api/v1/auth/sign-in')).rejects.toMatchObject({status: 401});

        expect(refresh).not.toHaveBeenCalled();
        expect(onExpired).not.toHaveBeenCalled();
    });
});
