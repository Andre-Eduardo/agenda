import {expect, test} from '@fixtures/test';

test.describe('Sign in page', () => {
    test('should load the sign in page', async ({signInPage}) => {
        await signInPage.navigate();
        await signInPage.verifyPageLoaded();
    });

    test('should sign in with valid credentials and redirect to the dashboard', async ({
        page,
        signInPage,
        createAuthenticatedProfessional,
    }) => {
        const professional = await createAuthenticatedProfessional({autoLogin: false});

        await signInPage.navigate();
        await signInPage.signIn(professional.user.username, professional.user.password);

        await expect(page).toHaveURL(/\/dashboard$/);
    });

    test('should refresh transparently when the access cookie expires', async ({
        context,
        page,
        dashboardPage,
        createAuthenticatedProfessional,
    }) => {
        await createAuthenticatedProfessional();
        await dashboardPage.navigate();
        await dashboardPage.verifyPageLoaded();
        const original = (await context.cookies()).find((cookie) => cookie.name === 'session.token.refresh');
        expect(original?.path).toBe('/api/v1/auth/refresh');

        // Browsers omit an expired access cookie. Remove only that cookie to exercise the same
        // flow without sleeping for the production access lifetime.
        await context.clearCookies({name: 'session.token'});
        const refreshed = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/v1/auth/refresh');

        await page.reload();
        expect((await refreshed).status()).toBe(204);
        await dashboardPage.verifyPageLoaded();

        const rotated = (await context.cookies()).find((cookie) => cookie.name === 'session.token.refresh');
        expect(rotated).toBeDefined();
        expect(rotated?.value).not.toBe(original?.value);
    });

    test('should show an error for invalid credentials', async ({
        signInPage,
        createAuthenticatedProfessional,
    }) => {
        const professional = await createAuthenticatedProfessional({autoLogin: false});

        await signInPage.navigate();
        await signInPage.signIn(professional.user.username, 'wrong-password');

        await signInPage.verifyInvalidCredentialsError();
    });

    test('should show required field errors on empty submit', async ({signInPage}) => {
        await signInPage.navigate();
        await signInPage.submitButton.click();

        await signInPage.verifyRequiredFieldErrors();
    });
});
