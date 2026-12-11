import type {ClinicId} from '@domain/clinic/entities';
import type {Procedure, ProcedureId} from '@domain/procedure/procedure.entity';

export interface ProcedureRepository {
    list(clinicId: ClinicId, includeInactive: boolean): Promise<Procedure[]>;
    findActive(clinicId: ClinicId, id: ProcedureId): Promise<Procedure | null>;
    findCapacities(clinicId: ClinicId, ids: ProcedureId[]): Promise<Map<string, number>>;
    create(procedure: Procedure): Promise<Procedure>;
    update(
        procedure: Omit<Procedure, 'maxConcurrentPatients'> & {maxConcurrentPatients?: number}
    ): Promise<Procedure | null>;
}

export const ProcedureRepository = Symbol('ProcedureRepository');
