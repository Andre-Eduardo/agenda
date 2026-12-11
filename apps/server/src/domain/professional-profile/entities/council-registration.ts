import {CouncilKind} from '@domain/professional-profile/entities/profession-kind';

/**
 * Região do CREFITO pela UF, só onde a região tem uma UF própria e conhecida. Nas demais o
 * documento sai como "CREFITO/UF".
 */
const CREFITO_REGION_BY_STATE: Readonly<Partial<Record<string, number>>> = {
    RJ: 2,
    SP: 3,
    MG: 4,
    RS: 5,
    PR: 8,
    SC: 10,
};

export type CouncilRegistration = {
    council: CouncilKind | null;
    councilState: string | null;
    registrationNumber: string | null;
};

/** Tira do número a sigla do conselho e a UF que o profissional às vezes digita junto. */
function bareNumber(council: CouncilKind, registrationNumber: string): string {
    return registrationNumber
        .trim()
        .replace(new RegExp(`^${council}\\s*[-/]?\\s*(?:[A-Z]{2}\\b)?\\s*[-/]?\\s*`, 'i'), '')
        .trim();
}

/** O documento só sai com conselho, número e UF (F21). */
export function hasCompleteCouncilRegistration(registration: CouncilRegistration): boolean {
    return (
        registration.council !== null &&
        registration.councilState !== null &&
        /^[A-Z]{2}$/.test(registration.councilState) &&
        registration.registrationNumber !== null &&
        bareNumber(registration.council, registration.registrationNumber).length > 0
    );
}

/**
 * Identificação do conselho como sai em cabeçalho, rodapé e assinatura:
 * "CRM-SP 123456", "CRP 06/123456", "CREFITO-3 12345-F", "CRN/BA 1234".
 */
export function formatCouncilRegistration(registration: CouncilRegistration): string | null {
    const {council, councilState, registrationNumber} = registration;

    if (council === null || councilState === null || registrationNumber === null) return null;

    const number = bareNumber(council, registrationNumber);

    if (number.length === 0) return null;

    switch (council) {
        case CouncilKind.CRP: {
            // O número do CRP já traz a região ("06/123456").
            return number.includes('/') ? `CRP ${number}` : `CRP-${councilState} ${number}`;
        }
        case CouncilKind.CREFITO: {
            const region = CREFITO_REGION_BY_STATE[councilState];

            return region === undefined ? `CREFITO/${councilState} ${number}` : `CREFITO-${region} ${number}`;
        }
        case CouncilKind.CRN: {
            return `CRN/${councilState} ${number}`;
        }
        case CouncilKind.CRM:
        case CouncilKind.COREN: {
            return `${council}-${councilState} ${number}`;
        }

        default: {
            return `${String(council)} ${number}`;
        }
    }
}
