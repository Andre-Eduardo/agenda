import {Prisma} from '@prisma/client';

/** Converts a Prisma DECIMAL column (money in BRL, two decimal places) to a domain number. */
export function decimalToNumber(value: Prisma.Decimal): number {
    return value.toNumber();
}

export function decimalToNumberOrNull(value: Prisma.Decimal | null): number | null {
    return value === null ? null : value.toNumber();
}

/** Converts a domain amount in BRL to a DECIMAL rounded to cents, never through a float column. */
export function numberToDecimal(value: number): Prisma.Decimal {
    return new Prisma.Decimal(value).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export function numberToDecimalOrNull(value: number | null): Prisma.Decimal | null {
    return value === null ? null : numberToDecimal(value);
}
