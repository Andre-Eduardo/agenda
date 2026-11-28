import {
    CashierPermission,
    ClinicPatientAccessPermission,
    DocumentPermissionPermission,
    PatientCallPermission,
    type Permission,
    PayoutPermission,
    ProfessionalAgendaAccessPermission,
} from '@domain/auth/permission';
import {type Clinic, ClinicAccountType} from '@domain/clinic/entities';

/**
 * Módulos de clínica: funcionalidades que só fazem sentido com mais de uma pessoa
 * trabalhando junto. Ao contrário dos pacotes de IA, valem para a clínica inteira
 * (sem vaga por membro) e saem do tipo de conta e das configurações da clínica,
 * não da licença.
 */
export enum OperationalModuleType {
    /** Equipe: membros, papéis, agenda delegada e gestão compartilhada de pacientes. */
    TEAM = 'TEAM',
    /** Recepção e painel de chamada de pacientes. */
    RECEPTION = 'RECEPTION',
    /** Turno de caixa: abertura, sangria, reforço, fechamento e conferência. */
    CASHIER = 'CASHIER',
    /** Repasse a profissionais. */
    PAYOUT = 'PAYOUT',
}

export type OperationalModuleDefinition = {
    readonly type: OperationalModuleType;
    readonly permissions: ReadonlySet<Permission>;
};

/**
 * Cadastrar membros (`clinic-member:create`) não entra aqui porque a mesma permissão
 * lista os membros, que o autônomo também precisa ver; a conta SOLO barra o segundo
 * membro no próprio serviço de cadastro.
 */
export const allOperationalModules: readonly OperationalModuleDefinition[] = [
    {
        type: OperationalModuleType.TEAM,
        permissions: new Set<Permission>([
            ...Object.values(ProfessionalAgendaAccessPermission),
            ...Object.values(ClinicPatientAccessPermission),
            ...Object.values(DocumentPermissionPermission),
        ]),
    },
    {
        type: OperationalModuleType.RECEPTION,
        permissions: new Set<Permission>(Object.values(PatientCallPermission)),
    },
    {
        type: OperationalModuleType.CASHIER,
        permissions: new Set<Permission>(Object.values(CashierPermission)),
    },
    {
        type: OperationalModuleType.PAYOUT,
        permissions: new Set<Permission>(Object.values(PayoutPermission)),
    },
];

/**
 * Módulos de clínica ligados: equipe e repasse só em CLINIC; recepção e caixa quando a
 * clínica ligou (o caixa vem ligado em CLINIC e desligado em SOLO).
 */
export function operationalModulesOf(
    clinic: Pick<Clinic, 'accountType' | 'receptionEnabled' | 'cashierEnabled'>
): Set<OperationalModuleType> {
    const modules = new Set<OperationalModuleType>();
    const isClinic = clinic.accountType === ClinicAccountType.CLINIC;

    if (isClinic) modules.add(OperationalModuleType.TEAM);

    if (clinic.receptionEnabled) modules.add(OperationalModuleType.RECEPTION);

    if (clinic.cashierEnabled) modules.add(OperationalModuleType.CASHIER);

    if (isClinic) modules.add(OperationalModuleType.PAYOUT);

    return modules;
}

/** Módulos de clínica que concedem a permissão (vazio quando não é de clínica). */
export function operationalModulesGranting(permission: Permission): OperationalModuleType[] {
    return allOperationalModules.filter((module) => module.permissions.has(permission)).map((module) => module.type);
}
