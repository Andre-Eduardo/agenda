import {
    CouncilKind,
    formatCouncilRegistration,
    hasCompleteCouncilRegistration,
} from '@domain/professional-profile/entities';

describe('formatCouncilRegistration', () => {
    it.each([
        [CouncilKind.CRM, 'SP', '123456', 'CRM-SP 123456'],
        [CouncilKind.CRM, 'SP', 'CRM-SP 123456', 'CRM-SP 123456'],
        [CouncilKind.CRP, 'SP', '06/123456', 'CRP 06/123456'],
        [CouncilKind.CRP, 'BA', '123456', 'CRP-BA 123456'],
        [CouncilKind.CREFITO, 'SP', '123456-F', 'CREFITO-3 123456-F'],
        [CouncilKind.CREFITO, 'BA', '98765-F', 'CREFITO/BA 98765-F'],
        [CouncilKind.CRN, 'BA', '1234', 'CRN/BA 1234'],
        [CouncilKind.COREN, 'RJ', '555', 'COREN-RJ 555'],
    ])('formats %s/%s %s as %s', (council, councilState, registrationNumber, expected) => {
        expect(formatCouncilRegistration({council, councilState, registrationNumber})).toBe(expected);
    });

    it.each([
        {council: null, councilState: 'SP', registrationNumber: '123'},
        {council: CouncilKind.CRM, councilState: null, registrationNumber: '123'},
        {council: CouncilKind.CRM, councilState: 'SP', registrationNumber: null},
        {council: CouncilKind.CRM, councilState: 'SP', registrationNumber: 'CRM-SP'},
    ])('returns null when the registration is incomplete (%o)', (registration) => {
        expect(formatCouncilRegistration(registration)).toBeNull();
        expect(hasCompleteCouncilRegistration(registration)).toBe(false);
    });

    it('accepts a complete registration', () => {
        expect(
            hasCompleteCouncilRegistration({council: CouncilKind.CRP, councilState: 'SP', registrationNumber: '06/1'})
        ).toBe(true);
    });
});
