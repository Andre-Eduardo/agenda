import {index, layout, rootRoute, route} from '@tanstack/virtual-file-routes';

/**
 * Central virtual route tree.
 *
 * Currently registers:
 *  - StackedLayout with a single Welcome placeholder at `/`
 *  - AuthLayout with a single Login placeholder at `/auth/login`
 *
 * Add new feature modules under `apps/web/src/views/modules/{module}/` and
 * register their routes here. See docs/frontend/02-routing.md.
 */
export const routes = rootRoute('../root.tsx', [
    layout('auth', '../layouts/AuthLayout/index.tsx', [
        route('/auth/login', filePath('auth', 'login')),
        route('/auth/sign-up', filePath('auth', 'sign-up')),
        route('/auth/forgot-password', filePath('auth', 'forgot-password')),
        route('/auth/reset-password', filePath('auth', 'reset-password')),
    ]),
    route('/patient-call', filePath('patient-call', 'display')),
    // Public legal pages (LGPD): reachable without login.
    route('/legal/privacy', filePath('legal', 'privacy')),
    route('/legal/terms', filePath('legal', 'terms')),
    layout('stackedLayout', '../layouts/StackedLayout/index.tsx', [
        index(filePath('welcome', 'index')),
        route('/dashboard', filePath('dashboard', 'index')),
        route('/reception', filePath('reception', 'index')),
        route('/recovery', filePath('recovery', 'index')),
        route('/appointments', filePath('appointments', 'index')),
        route('/calendar', filePath('appointments', 'calendar')),
        route('/reports', filePath('reports', 'index')),
        route('/patients', filePath('patients', 'index')),
        route('/patients/new', filePath('patients', 'new')),
        route('/patients/$patientId', filePath('patients', 'detail')),
        route('/patients/$patientId/edit', filePath('patients', 'edit')),
        route('/patients/$patientId/records/new', filePath('patients', 'records/new')),
        route('/patients/$patientId/records/$recordId', filePath('patients', 'records/detail')),
        route('/patients/$patientId/forms', filePath('patients', 'forms/list')),
        route('/patients/$patientId/forms/$formId', filePath('patients', 'forms/detail')),
        route('/settings', filePath('settings', 'index')),
        route('/professionals', filePath('professionals', 'index')),
        route('/team', filePath('team', 'index')),
        route('/team/$memberId', filePath('team', 'detail')),
        route('/financial', filePath('financial', 'index')),
        route('/cashier', filePath('cashier', 'index')),
        route('/admin/clinics', filePath('admin', 'index')),
        route('/admin/clinics/$clinicId', filePath('admin', 'detail')),
        route('/admin/support-users', filePath('admin', 'support-users')),
    ]),
]);

export function filePathLayout(module: string): string {
    return `${module}/layout.tsx`;
}

export function filePath(module: string, page: string): string {
    return `${module}/pages/${page}/index.tsx`;
}
