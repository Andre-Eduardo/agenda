import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {RouterProvider, createRouter} from '@tanstack/react-router';
import {Toaster} from '@/components/ui/componentes/sonner';
import {installSessionRefresh} from '@/lib/session-refresh';
import {AppLoader} from '@/views/components/AppLoader';
import {QueryErrorHandler} from '@/views/components/QueryErrorHandler';
import {ThemeProvider} from '@/views/components/ThemeProvider';
import {ErrorPage} from '@/views/pages/ErrorPage';
import {NotFoundPage} from '@/views/pages/NotFoundPage';
import './translations/i18n';
import {routeTree} from './routeTree.gen';
import {useAppStore} from './store/appStore';

const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 30 * 1000,
            gcTime: 5 * 60 * 1000,
        },
    },
});

export const router = createRouter({
    routeTree,
    context: {
        queryClient,
        auth: false,
    },
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    defaultPendingComponent: AppLoader,
    defaultErrorComponent: ({error, reset}) => <ErrorPage error={error} reset={reset} />,
    defaultNotFoundComponent: () => <NotFoundPage />,
});

const disposeSessionRefresh = installSessionRefresh(() => {
    const {pathname} = window.location;

    useAppStore.getState().setAuth(false);
    queryClient.clear();

    const loginPath = pathname === '/auth/login' ? pathname : `/auth/login?redirect=${encodeURIComponent(pathname)}`;

    window.location.replace(loginPath);
});

import.meta.hot?.dispose(disposeSessionRefresh);

declare module '@tanstack/react-router' {
    interface Register {
        router: typeof router;
    }
}

export function App() {
    const auth = useAppStore((state) => state.auth);

    return (
        <ThemeProvider>
            <QueryClientProvider client={queryClient}>
                <QueryErrorHandler />
                <RouterProvider router={router} context={{auth, queryClient}} />
                <Toaster richColors position="top-right" />
            </QueryClientProvider>
        </ThemeProvider>
    );
}
