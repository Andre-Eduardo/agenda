import {useGetCurrentClinicMember, useGetMemberProfessionProfile, type ProfessionProfile} from '@agenda-app/client';

const PROFILE_STALE_TIME = 10 * 60 * 1000;

/**
 * Perfil da profissão (rótulos do prontuário, condutas, documentos e padrões de agenda) de um
 * membro da clínica. Sem `memberId`, usa o membro logado. Toda diferença entre profissões deve
 * sair daqui, nunca de `if (profissão === ...)` nas telas.
 */
export function useProfessionProfile(memberId?: string | null): {
    profile: ProfessionProfile | undefined;
    isLoading: boolean;
} {
    const current = useGetCurrentClinicMember({query: {enabled: !memberId, staleTime: PROFILE_STALE_TIME}});
    const targetId = memberId ?? current.data?.id ?? '';
    const query = useGetMemberProfessionProfile(targetId, {
        query: {enabled: !!targetId, staleTime: PROFILE_STALE_TIME},
    });

    return {profile: query.data, isLoading: (!memberId && current.isPending) || (!!targetId && query.isPending)};
}
