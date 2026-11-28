import {AggregateRoot, type AllEntityProps, type EntityJson} from '@domain/@shared/entity';
import {EntityId} from '@domain/@shared/entity/id';
import {InvalidInputException, PreconditionException} from '@domain/@shared/exceptions';
import type {ClinicId} from '@domain/clinic/entities';

export enum FinancialCategoryKind {
    INCOME = 'INCOME',
    EXPENSE = 'EXPENSE',
}

export const FinancialCategoryExceptions = {
    not_found: 'financial_category.not_found',
    name_required: 'financial_category.name_required',
    already_exists: 'financial_category.already_exists',
    system_category: 'financial_category.system_category',
    wrong_kind: 'financial_category.wrong_kind',
} as const;

/** Categorias que toda clínica recebe; as de sistema são usadas pelos lançamentos automáticos. */
export const DEFAULT_FINANCIAL_CATEGORIES: ReadonlyArray<{name: string; kind: FinancialCategoryKind; isSystem: boolean}> =
    [
        {name: 'Atendimentos', kind: FinancialCategoryKind.INCOME, isSystem: true},
        {name: 'Pacotes', kind: FinancialCategoryKind.INCOME, isSystem: true},
        {name: 'Assinaturas', kind: FinancialCategoryKind.INCOME, isSystem: true},
        {name: 'Convênios', kind: FinancialCategoryKind.INCOME, isSystem: true},
        {name: 'Outras receitas', kind: FinancialCategoryKind.INCOME, isSystem: false},
        {name: 'Repasse a profissionais', kind: FinancialCategoryKind.EXPENSE, isSystem: true},
        {name: 'Aluguel', kind: FinancialCategoryKind.EXPENSE, isSystem: false},
        {name: 'Salários e encargos', kind: FinancialCategoryKind.EXPENSE, isSystem: false},
        {name: 'Materiais e insumos', kind: FinancialCategoryKind.EXPENSE, isSystem: false},
        {name: 'Impostos', kind: FinancialCategoryKind.EXPENSE, isSystem: false},
        {name: 'Contas de consumo', kind: FinancialCategoryKind.EXPENSE, isSystem: false},
        {name: 'Outras despesas', kind: FinancialCategoryKind.EXPENSE, isSystem: false},
    ];

/** Categoria de receita ou despesa (plano de contas simples da clínica). */
export class FinancialCategory extends AggregateRoot<FinancialCategoryId> {
    clinicId: ClinicId;
    name: string;
    kind: FinancialCategoryKind;
    active: boolean;
    isSystem: boolean;

    constructor(props: AllEntityProps<FinancialCategory>) {
        super(props);
        this.clinicId = props.clinicId;
        this.name = props.name;
        this.kind = props.kind;
        this.active = props.active;
        this.isSystem = props.isSystem;
    }

    static create(props: {clinicId: ClinicId; name: string; kind: FinancialCategoryKind; isSystem?: boolean}): FinancialCategory {
        const now = new Date();

        return new FinancialCategory({
            id: FinancialCategoryId.generate(),
            clinicId: props.clinicId,
            name: requireName(props.name),
            kind: props.kind,
            active: true,
            isSystem: props.isSystem ?? false,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
        });
    }

    change(props: {name?: string; active?: boolean}): void {
        if (props.name !== undefined && props.name.trim() !== this.name) {
            // Os lançamentos automáticos acham a categoria de sistema pelo nome.
            if (this.isSystem) {
                throw new PreconditionException(FinancialCategoryExceptions.system_category);
            }

            this.name = requireName(props.name);
        }

        if (props.active !== undefined && props.active !== this.active) {
            if (this.isSystem && !props.active) {
                throw new PreconditionException(FinancialCategoryExceptions.system_category);
            }

            this.active = props.active;
        }

        this.update();
    }

    toJSON(): EntityJson<FinancialCategory> {
        return {
            id: this.id.toJSON(),
            clinicId: this.clinicId.toJSON(),
            name: this.name,
            kind: this.kind,
            active: this.active,
            isSystem: this.isSystem,
            createdAt: this.createdAt.toJSON(),
            updatedAt: this.updatedAt.toJSON(),
            deletedAt: null,
        };
    }
}

function requireName(name: string): string {
    const text = name.trim();

    if (text.length === 0) {
        throw new InvalidInputException(FinancialCategoryExceptions.name_required);
    }

    return text;
}

export class FinancialCategoryId extends EntityId<'FinancialCategoryId'> {
    static from(value: string): FinancialCategoryId {
        return new FinancialCategoryId(value);
    }

    static generate(): FinancialCategoryId {
        return new FinancialCategoryId();
    }
}
