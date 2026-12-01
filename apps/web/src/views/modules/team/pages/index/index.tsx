import {useState} from 'react';
import {
    useGetCurrentClinicMember,
    useGetCurrentLicense,
    useListClinicMembers,
    type ClinicMemberRolesItem,
} from '@agenda-app/client';
import {createFileRoute, Link} from '@tanstack/react-router';
import {ChevronRight, Link2, Plus, UserCog} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {AvatarInitials} from '@/components/ui/componentes/avatar';
import {Badge, type badgeVariants} from '@/components/ui/componentes/badge';
import {Button} from '@/components/ui/componentes/button';
import {EmptyStateCard} from '@/components/ui/componentes/empty-state';
import {Skeleton} from '@/components/ui/componentes/skeleton';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/componentes/table';
import {useCanState} from '@/hooks/useCan';
import {ClinicModuleGate} from '@/views/components/ClinicModuleGate';
import {Page} from '@/views/components/Page';
import {AddMemberDialog, type AddMemberMode} from '../../components/AddMemberDialog';
import {linkCell, memberCell, memberName, roleBadges, skeletonRow} from './styles';

function GatedTeamPage() {
    return (
        <ClinicModuleGate module="TEAM">
            <TeamPage />
        </ClinicModuleGate>
    );
}

export const Route = createFileRoute('/_stackedLayout/team')({
    component: GatedTeamPage,
});

type BadgeVariant = NonNullable<Parameters<typeof badgeVariants>[0]>['variant'];

const ROLE_BADGE_VARIANT: Record<ClinicMemberRolesItem, BadgeVariant> = {
    OWNER: 'default',
    ADMIN: 'default',
    PROFESSIONAL: 'success',
    SECRETARY: 'warning',
    VIEWER: 'secondary',
};

function TeamPage() {
    const {t} = useTranslation();
    const permission = useCanState({has: 'clinic-member:create'});
    const meQuery = useGetCurrentClinicMember();
    const clinicId = meQuery.data?.clinicId;
    const canManageTeam = permission.allowed && !!clinicId;
    const membersQuery = useListClinicMembers({clinicId: clinicId ?? ''}, {query: {enabled: canManageTeam}});
    const licenseQuery = useGetCurrentLicense({query: {enabled: canManageTeam}});
    const [memberMode, setMemberMode] = useState<AddMemberMode | null>(null);

    const isLoading = permission.isLoading || meQuery.isLoading || membersQuery.isLoading;
    const loadFailed = permission.isError || meQuery.isError || membersQuery.isError;
    const members = membersQuery.data ?? [];
    const seats = licenseQuery.data?.professionals;

    return (
        <Page
            responsiveActions
            title={t('team.title')}
            subtitle={t('team.subtitle')}
            actions={
                canManageTeam && (
                    <>
                        <Button size="sm" variant="outline" onClick={() => setMemberMode('link')}>
                            <Link2 size={16} />
                            {t('team.linkAccount')}
                        </Button>
                        <Button size="sm" onClick={() => setMemberMode('create')}>
                            <Plus size={16} />
                            {t('team.createAccount')}
                        </Button>
                    </>
                )
            }
        >
            {canManageTeam && memberMode && (
                <AddMemberDialog
                    mode={memberMode}
                    canAssignOwner={meQuery.data?.roles.includes('OWNER') ?? false}
                    onClose={() => setMemberMode(null)}
                    onCreated={() => {
                        void membersQuery.refetch();
                        void licenseQuery.refetch();
                    }}
                />
            )}
            {seats && canManageTeam && (
                <p>{t(seats.max === null ? 'team.seats.unlimited' : 'team.seats.limited', seats)}</p>
            )}
            {isLoading && (
                <div>
                    <Skeleton className={skeletonRow} />
                    <Skeleton className={skeletonRow} />
                    <Skeleton className={skeletonRow} />
                </div>
            )}
            {!isLoading && loadFailed && <p role="alert">{t('team.errors.loadFailed')}</p>}
            {!isLoading && !loadFailed && !canManageTeam && <p role="alert">{t('team.errors.forbidden')}</p>}
            {!isLoading && !loadFailed && canManageTeam && members.length === 0 && (
                <EmptyStateCard
                    icon={<UserCog size={24} />}
                    title={t('team.emptyTitle')}
                    description={t('team.emptyDescription')}
                />
            )}
            {!isLoading && canManageTeam && members.length > 0 && (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>{t('team.member')}</TableHead>
                            <TableHead>{t('team.role')}</TableHead>
                            <TableHead>{t('team.status')}</TableHead>
                            <TableHead />
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {members.map((member) => (
                            <TableRow key={member.id}>
                                <TableCell>
                                    <div className={memberCell}>
                                        <AvatarInitials name={member.displayName ?? '—'} size="sm" />
                                        <span className={memberName}>{member.displayName ?? t('team.unnamed')}</span>
                                        {member.id === meQuery.data?.id && (
                                            <Badge variant="outline">{t('team.you')}</Badge>
                                        )}
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <div className={roleBadges}>
                                        {member.roles.map((role) => (
                                            <Badge key={role} variant={ROLE_BADGE_VARIANT[role]}>
                                                {t(`team.roles.${role}`)}
                                            </Badge>
                                        ))}
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <Badge variant={member.isActive ? 'success' : 'destructive'}>
                                        {t(member.isActive ? 'team.active' : 'team.inactive')}
                                    </Badge>
                                </TableCell>
                                <TableCell>
                                    <Link
                                        to="/team/$memberId"
                                        params={{memberId: member.id}}
                                        className={linkCell}
                                        aria-label={t('team.viewMember')}
                                    >
                                        <ChevronRight size={16} />
                                    </Link>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </Page>
    );
}
