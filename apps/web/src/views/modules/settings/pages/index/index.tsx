import {useState, useId, type ReactNode} from 'react';
import {
    AxiosError,
    useGetCurrentUser,
    useUpdateUser,
    useSearchProfessionals,
    useUpdateProfessional,
    useChangeUserPassword,
    useGetCurrentClinicMember,
    useGetClinic,
    useUpdateClinic,
    useListRooms,
    useCreateRoom,
    useUpdateRoom,
    useDeleteRoom,
    useGetSubscription,
    useGetMemberUsage,
    useGetMemberAddons,
    useGetAddonCatalog,
    useListPayments,
    useActivateSubscription,
    useChangePlan,
    useCancelSubscription,
    usePurchaseAddon,
    useGetCurrentLicense,
    useSetModuleMembers,
    useListClinicMembers,
    type ModuleType,
    CouncilKind,
    ProfessionKind,
    type Professional,
    type UpdateClinicDto,
    type UpdateProfessionalInputDto,
    type Room,
    type ActivateSubscriptionDto,
    type AddonCatalogItem,
    type ApiProblem,
    type ChangePaymentPlanDto,
    type ClinicLicenseModule,
    type ClinicMember,
    type PurchaseAddonDto,
    type UsageMetricDto,
} from '@agenda-app/client';
import type {UseQueryResult} from '@tanstack/react-query';
import {createFileRoute} from '@tanstack/react-router';
import {
    Briefcase,
    Calendar,
    Camera,
    Check,
    ChevronLeft,
    ChevronRight,
    CreditCard,
    DoorOpen,
    Hospital,
    Minus,
    PackagePlus,
    KeyRound,
    Laptop,
    Lock,
    LogOut,
    MessageCircle,
    BellRing,
    MonitorSmartphone,
    Plus,
    ShieldCheck,
    Sliders,
    Stethoscope,
    Smartphone,
    Sparkles,
    MonitorSpeaker,
    Trash2,
    UserRound,
} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {toast} from 'sonner';
import {z} from 'zod';
import {Button} from '@/components/ui/componentes/button';
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/componentes/dialog';
import {Input} from '@/components/ui/componentes/input';
import {Label} from '@/components/ui/componentes/label';
import {SegmentedControl, SegmentedControlItem} from '@/components/ui/componentes/segmented-control';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/componentes/select';
import {Skeleton} from '@/components/ui/componentes/skeleton';
import {useAccount} from '@/hooks/useAccount';
import {useCan} from '@/hooks/useCan';
import {formatBRL} from '@/lib/utils';
import {MODULE_ICONS, MODULE_LABELS} from '@/utils/ai-modules';
import {translateApiError} from '@/utils/translate-api-error';
import {AgendaScheduleEditor} from '@/views/components/AgendaScheduleEditor';
import {ConfirmDialog} from '@/views/components/ConfirmDialog';
import {PatientCallPanelSettings} from '@/views/modules/patient-call/components/PanelSettings';
import {ClinicAccountSection} from '@/views/modules/settings/components/ClinicAccountSection';
import {HolidaysSection} from '@/views/modules/settings/components/HolidaysSection';
import {RemindersSection} from '@/views/modules/settings/components/RemindersSection';
import {WhatsAppSection} from '@/views/modules/settings/components/WhatsAppSection';
import {capacitySchema} from '../../components/capacity-schema';
import {ProcedureCatalog} from '../../components/ProcedureCatalog';
import {
    FooterBar,
    FormCard,
    FormSection,
    PageHeading,
    PageShell,
    Placeholder,
    ProfileHeader,
    SkeletonTabContent,
    TabList,
    fieldError,
    fieldHint,
    fieldLabel,
    fieldOptional,
    fieldRequired,
    formCardP16,
    gridSpan,
    monoInput,
    mt4,
    placeholderIcon,
    pr10,
    pwdBarFill,
    pwdLabel,
    sectionSub,
    sectionTitle,
    sessionBadge,
    sessionDevice,
    sessionEndBtn,
    sessionRow,
    sessionSub,
    sessionWhen,
    shrink0,
    sideNavItem,
    skeletonH10,
    skeletonH4W48,
    tabButton,
    tabNum,
    roomAddRow,
    roomList,
    roomNameText,
    roomRow,
    planCard,
    planInfo,
    planNameText,
    planPeriodText,
    planActions,
    statusBadge,
    usageGrid,
    usageRow,
    usageRowHead,
    usageBarTrack,
    usageBarFill,
    alertBanner,
    addonGrid,
    addonCard,
    addonCardTitle,
    addonCardMeta,
    addonCardPrice,
    dataTable,
    inlineForm,
    inlineFormField,
    emptyRowText,
    dialogBody,
    summaryCard,
    summaryRow,
    summaryTotalRow,
    noteText,
    qtyStepper,
    qtyValue,
} from './styles';

// ─── Route ───────────────────────────────────────────────────────────────────

export const Route = createFileRoute('/_stackedLayout/settings')({
    component: SettingsPage,
});

// ─── Constants ───────────────────────────────────────────────────────────────

const PROFESSIONS: ReadonlyArray<{
    value: string;
    label: string;
    registry: string;
    kind: ProfessionKind;
    council: CouncilKind | null;
}> = [
    {value: 'medico', label: 'Médico', registry: 'CRM', kind: ProfessionKind.MEDICINE, council: CouncilKind.CRM},
    {
        value: 'psicologo',
        label: 'Psicólogo',
        registry: 'CRP',
        kind: ProfessionKind.PSYCHOLOGY,
        council: CouncilKind.CRP,
    },
    {
        value: 'fisioterapeuta',
        label: 'Fisioterapeuta',
        registry: 'CREFITO',
        kind: ProfessionKind.PHYSIOTHERAPY,
        council: CouncilKind.CREFITO,
    },
    {value: 'fonoaudiologo', label: 'Fonoaudiólogo', registry: 'CRFa', kind: ProfessionKind.OTHER, council: null},
    {
        value: 'nutricionista',
        label: 'Nutricionista',
        registry: 'CRN',
        kind: ProfessionKind.NUTRITION,
        council: CouncilKind.CRN,
    },
    {
        value: 'enfermeiro',
        label: 'Enfermeiro',
        registry: 'COREN',
        kind: ProfessionKind.NURSING,
        council: CouncilKind.COREN,
    },
    {value: 'outro', label: 'Outro', registry: 'Registro', kind: ProfessionKind.OTHER, council: null},
];

const SPECIALTIES: Record<string, string[]> = {
    medico: [
        'Cardiologia',
        'Clínica geral',
        'Dermatologia',
        'Endocrinologia',
        'Gastroenterologia',
        'Geriatria',
        'Ginecologia',
        'Neurologia',
        'Ortopedia',
        'Pediatria',
        'Pneumologia',
        'Psiquiatria',
    ],
    psicologo: ['Clínica', 'Cognitivo-comportamental', 'Psicanálise', 'Neuropsicologia', 'Hospitalar'],
    fisioterapeuta: ['Ortopédica', 'Neurológica', 'Respiratória', 'Esportiva', 'RPG'],
    fonoaudiologo: ['Linguagem', 'Voz', 'Audiologia', 'Motricidade orofacial'],
    nutricionista: ['Clínica', 'Esportiva', 'Materno-infantil', 'Oncológica'],
    enfermeiro: ['UTI', 'Saúde da família', 'Centro cirúrgico'],
    outro: [],
};

const UFS = [
    'AC',
    'AL',
    'AP',
    'AM',
    'BA',
    'CE',
    'DF',
    'ES',
    'GO',
    'MA',
    'MT',
    'MS',
    'MG',
    'PA',
    'PB',
    'PR',
    'PE',
    'PI',
    'RJ',
    'RN',
    'RS',
    'RO',
    'RR',
    'SC',
    'SP',
    'SE',
    'TO',
];

const PROFILE_TABS = [
    {key: 'identity', num: '1', label: 'Foto e identidade', icon: UserRound},
    {key: 'pro', num: '2', label: 'Dados profissionais', icon: Briefcase},
    {key: 'office', num: '3', label: 'Consultório', icon: Hospital},
    {key: 'security', num: '4', label: 'Segurança e acesso', icon: ShieldCheck},
] as const;

type TabKey = 'identity' | 'pro' | 'office' | 'security';
type Section =
    | 'perfil'
    | 'agenda'
    | 'assinatura'
    | 'salas'
    | 'painel'
    | 'whatsapp'
    | 'lembretes'
    | 'ia'
    | 'geral'
    | 'procedures';

const SECTION_LABELS: Record<Exclude<Section, 'procedures'>, string> = {
    perfil: 'Perfil',
    agenda: 'Agenda',
    assinatura: 'Assinatura',
    salas: 'Salas',
    painel: 'Painel de chamada',
    whatsapp: 'WhatsApp',
    lembretes: 'Lembretes',
    ia: 'Módulos de IA',
    geral: 'Geral',
};

// ─── Page ────────────────────────────────────────────────────────────────────

export function SettingsPage() {
    const {t} = useTranslation();
    const [section, setSection] = useState<Section>('perfil');
    const canManageProcedures = useCan({has: 'procedure:manage'});
    const canViewAiModules = useCan({has: 'clinic-module:view'});
    const canViewWhatsApp = useCan({has: 'whatsapp:view'});
    const canViewReminders = useCan({has: 'clinic-reminder-config:view'});
    const {hasClinicModule} = useAccount();
    const canConfigurePanel = useCan({has: 'patient-call:configure'}) && hasClinicModule('RECEPTION');

    return (
        <PageShell>
            {/* Breadcrumb */}
            <nav className="breadcrumb">
                <span className="crumb-link">Configurações</span>
                <span className="crumb-sep">›</span>
                <span className="crumb-current">
                    {section === 'procedures' ? t('procedure.title') : SECTION_LABELS[section]}
                </span>
            </nav>

            <div className="layout">
                {/* Side nav */}
                <aside className="side-nav">
                    <div className="nav-title">Configurações</div>
                    <button
                        type="button"
                        className={sideNavItem({active: section === 'perfil'})}
                        onClick={() => setSection('perfil')}
                    >
                        <UserRound size={15} />
                        <span>Perfil</span>
                    </button>
                    <button
                        type="button"
                        className={sideNavItem({active: section === 'agenda'})}
                        onClick={() => setSection('agenda')}
                    >
                        <Calendar size={15} />
                        <span>Agenda</span>
                    </button>
                    <button
                        type="button"
                        className={sideNavItem({active: section === 'assinatura'})}
                        onClick={() => setSection('assinatura')}
                    >
                        <CreditCard size={15} />
                        <span>Assinatura</span>
                    </button>
                    <button
                        type="button"
                        className={sideNavItem({active: section === 'salas'})}
                        onClick={() => setSection('salas')}
                    >
                        <DoorOpen size={15} />
                        <span>Salas</span>
                    </button>
                    {canConfigurePanel && (
                        <button
                            type="button"
                            className={sideNavItem({active: section === 'painel'})}
                            onClick={() => setSection('painel')}
                        >
                            <MonitorSpeaker size={15} />
                            <span>{t('patientCall.settings')}</span>
                        </button>
                    )}
                    {canManageProcedures && (
                        <button
                            type="button"
                            className={sideNavItem({active: section === 'procedures'})}
                            onClick={() => setSection('procedures')}
                        >
                            <Stethoscope size={15} />
                            <span>{t('procedure.title')}</span>
                        </button>
                    )}
                    {canViewWhatsApp && (
                        <button
                            type="button"
                            className={sideNavItem({active: section === 'whatsapp'})}
                            onClick={() => setSection('whatsapp')}
                        >
                            <MessageCircle size={15} />
                            <span>WhatsApp</span>
                        </button>
                    )}
                    {canViewReminders && (
                        <button
                            type="button"
                            className={sideNavItem({active: section === 'lembretes'})}
                            onClick={() => setSection('lembretes')}
                        >
                            <BellRing size={15} />
                            <span>Lembretes</span>
                        </button>
                    )}
                    {canViewAiModules && (
                        <button
                            type="button"
                            className={sideNavItem({active: section === 'ia'})}
                            onClick={() => setSection('ia')}
                        >
                            <Sparkles size={15} />
                            <span>Módulos de IA</span>
                        </button>
                    )}
                    <button
                        type="button"
                        className={sideNavItem({active: section === 'geral'})}
                        onClick={() => setSection('geral')}
                    >
                        <Sliders size={15} />
                        <span>Geral</span>
                    </button>
                </aside>

                {/* Content */}
                <div className="content">
                    {section === 'perfil' && <ProfileForm />}
                    {section === 'agenda' && <AgendaSection />}
                    {section === 'assinatura' && <SubscriptionSection />}
                    {section === 'salas' && <RoomsSection />}
                    {section === 'painel' && canConfigurePanel && <PatientCallPanelSettings />}
                    {section === 'procedures' && canManageProcedures && <ProcedureCatalog />}
                    {section === 'whatsapp' && canViewWhatsApp && <WhatsAppSection />}
                    {section === 'lembretes' && canViewReminders && <RemindersSection />}
                    {section === 'ia' && canViewAiModules && <AiModulesSection />}
                    {section === 'geral' && <GeneralSection />}
                </div>
            </div>
        </PageShell>
    );
}

// ─── General (placeholder) ───────────────────────────────────────────────────

function GeneralSection() {
    return <ClinicAccountSection />;
}

// ─── Agenda (working hours + blocks) ───────────────────────────────────────────

function AgendaSection() {
    const memberQuery = useGetCurrentClinicMember();

    return (
        <div>
            <PageHeading>
                <h1 className="title">Agenda</h1>
                <p className="sub">
                    Configure seu expediente semanal e bloqueios de agenda (férias, ausências pontuais).
                </p>
            </PageHeading>

            <FormCard>
                {memberQuery.isLoading && (
                    <SkeletonTabContent>
                        <Skeleton className={skeletonH4W48} />
                        <div className="sk-grid">
                            <Skeleton className={skeletonH10} />
                            <Skeleton className={skeletonH10} />
                        </div>
                    </SkeletonTabContent>
                )}
                {!memberQuery.isLoading && memberQuery.data && <AgendaScheduleEditor memberId={memberQuery.data.id} />}
                {!memberQuery.isLoading && !memberQuery.data && (
                    <Placeholder>
                        <div className="ph-title">Não foi possível carregar seu perfil de membro.</div>
                    </Placeholder>
                )}
            </FormCard>
            <HolidaysSection />
        </div>
    );
}

// ─── Salas ──────────────────────────────────────────────────────────────────

const newRoomSchema = z.object({name: z.string().trim().min(1).max(255), capacity: capacitySchema});

function RoomsSection() {
    const {t} = useTranslation();
    const capacityId = useId();
    const memberQuery = useGetCurrentClinicMember();
    const clinicId = memberQuery.data?.clinicId;

    const clinicQuery = useGetClinic(clinicId ?? '', {query: {enabled: !!clinicId}});
    const roomManagementEnabled = clinicQuery.data?.roomManagementEnabled ?? false;

    const roomsQuery = useListRooms({query: {enabled: roomManagementEnabled}});

    const updateClinic = useUpdateClinic();
    const createRoom = useCreateRoom();
    const updateRoom = useUpdateRoom();
    const deleteRoom = useDeleteRoom();

    const [newRoomName, setNewRoomName] = useState('');
    const [newRoomCapacity, setNewRoomCapacity] = useState('1');
    const [invalidCapacity, setInvalidCapacity] = useState(false);
    const [editingRoom, setEditingRoom] = useState<Room | null>(null);

    const isLoading = memberQuery.isLoading || clinicQuery.isLoading;

    function handleToggleRoomManagement(enabled: boolean) {
        if (!clinicId) return;

        updateClinic.mutate(
            // Orval marks every field of UpdateClinicDto as required even though the API
            // accepts a partial update (same known issue as UpdateProfessionalInputDto).
            {clinicId, data: {roomManagementEnabled: enabled} as UpdateClinicDto},
            {
                onSuccess: () => {
                    toast.success(enabled ? 'Gerenciamento de salas ativado' : 'Gerenciamento de salas desativado');
                    void clinicQuery.refetch();
                },
                onError: () => toast.error('Erro ao atualizar configuração.'),
            }
        );
    }

    function handleCreateRoom() {
        const room = newRoomSchema.safeParse({name: newRoomName, capacity: Number(newRoomCapacity)});

        if (!room.success) {
            setInvalidCapacity(room.error.issues.some((issue) => issue.path[0] === 'capacity'));

            return;
        }

        createRoom.mutate(
            {data: room.data},
            {
                onSuccess: () => {
                    toast.success('Sala criada');
                    setNewRoomName('');
                    setNewRoomCapacity('1');
                    void roomsQuery.refetch();
                },
                onError: () => toast.error('Erro ao criar sala.'),
            }
        );
    }

    function handleToggleRoomActive(roomId: string, active: boolean) {
        updateRoom.mutate(
            {roomId, data: {active}},
            {
                onSuccess: () => void roomsQuery.refetch(),
                onError: () => toast.error('Erro ao atualizar sala.'),
            }
        );
    }

    function handleDeleteRoom(roomId: string) {
        deleteRoom.mutate(
            {roomId},
            {
                onSuccess: () => {
                    toast.success('Sala removida');
                    void roomsQuery.refetch();
                },
                onError: () => toast.error('Erro ao remover sala.'),
            }
        );
    }

    return (
        <div>
            <PageHeading>
                <h1 className="title">Salas</h1>
                <p className="sub">{t('roomCapacity.description')}</p>
            </PageHeading>

            <FormCard>
                {isLoading ? (
                    <SkeletonTabContent>
                        <Skeleton className={skeletonH4W48} />
                        <div className="sk-grid">
                            <Skeleton className={skeletonH10} />
                            <Skeleton className={skeletonH10} />
                        </div>
                    </SkeletonTabContent>
                ) : (
                    <FormSection>
                        <div className="sec-head">
                            <span className="sec-num">1</span>
                            <div>
                                <div className={sectionTitle}>Gerenciamento de salas</div>
                                <div className={sectionSub}>{t('roomCapacity.management')}</div>
                            </div>
                        </div>

                        <SegmentedControl
                            value={roomManagementEnabled ? 'on' : 'off'}
                            onValueChange={(v) => handleToggleRoomManagement(v === 'on')}
                        >
                            <SegmentedControlItem value="on">Ativado</SegmentedControlItem>
                            <SegmentedControlItem value="off">Desativado</SegmentedControlItem>
                        </SegmentedControl>

                        {roomManagementEnabled && (
                            <div className="sub-section">
                                <div className="sub-head">
                                    <DoorOpen size={14} className="sub-icon" />
                                    Salas cadastradas
                                    <span className="sub-tag">{roomsQuery.data?.length ?? 0} sala(s)</span>
                                </div>

                                <div className={roomList}>
                                    {(roomsQuery.data ?? []).length === 0 && (
                                        <p className={sectionSub}>Nenhuma sala cadastrada ainda.</p>
                                    )}
                                    {(roomsQuery.data ?? []).map((room) => (
                                        <div key={room.id} className={roomRow} role="group" aria-label={room.name}>
                                            <span className={roomNameText}>{room.name}</span>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                aria-label={t('roomCapacity.editRoom', {name: room.name})}
                                                onClick={() => setEditingRoom(room)}
                                            >
                                                {t('roomCapacity.summary', {count: room.capacity})}
                                            </Button>
                                            <SegmentedControl
                                                value={room.active ? 'on' : 'off'}
                                                onValueChange={(v) => handleToggleRoomActive(room.id, v === 'on')}
                                            >
                                                <SegmentedControlItem value="on">Ativa</SegmentedControlItem>
                                                <SegmentedControlItem value="off">Inativa</SegmentedControlItem>
                                            </SegmentedControl>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                aria-label="Remover sala"
                                                disabled={deleteRoom.isPending}
                                                onClick={() => handleDeleteRoom(room.id)}
                                            >
                                                <Trash2 size={13} />
                                            </Button>
                                        </div>
                                    ))}
                                </div>

                                <div className={roomAddRow}>
                                    <Input
                                        className="min-w-40 flex-1"
                                        placeholder="Nome da sala, ex.: Consultório 2"
                                        maxLength={255}
                                        value={newRoomName}
                                        onChange={(e) => setNewRoomName(e.target.value)}
                                    />
                                    <div className="shrink-0">
                                        <Label htmlFor={capacityId}>{t('roomCapacity.label')}</Label>
                                        <Input
                                            id={capacityId}
                                            className="w-24"
                                            type="number"
                                            min={1}
                                            step={1}
                                            value={newRoomCapacity}
                                            aria-invalid={invalidCapacity}
                                            aria-describedby={invalidCapacity ? `${capacityId}-error` : undefined}
                                            onChange={(event) => {
                                                setNewRoomCapacity(event.target.value);
                                                setInvalidCapacity(false);
                                            }}
                                        />
                                    </div>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={!newRoomName.trim() || createRoom.isPending}
                                        onClick={handleCreateRoom}
                                    >
                                        <Plus size={13} />
                                        Adicionar sala
                                    </Button>
                                </div>
                                {invalidCapacity && (
                                    <p id={`${capacityId}-error`} role="alert">
                                        {t('roomCapacity.invalid')}
                                    </p>
                                )}
                            </div>
                        )}
                    </FormSection>
                )}
            </FormCard>
            {editingRoom && (
                <RoomCapacityDialog
                    room={editingRoom}
                    onClose={() => setEditingRoom(null)}
                    onSaved={() => void roomsQuery.refetch()}
                />
            )}
        </div>
    );
}

function RoomCapacityDialog({room, onClose, onSaved}: {room: Room; onClose: () => void; onSaved: () => void}) {
    const {t} = useTranslation();
    const capacityId = useId();
    const update = useUpdateRoom();
    const [value, setValue] = useState(String(room.capacity));
    const [invalid, setInvalid] = useState(false);

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent aria-describedby={undefined}>
                <DialogHeader>
                    <DialogTitle>{t('roomCapacity.editRoom', {name: room.name})}</DialogTitle>
                </DialogHeader>
                <form
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();

                        const capacity = capacitySchema.safeParse(Number(value));

                        if (!capacity.success) {
                            setInvalid(true);

                            return;
                        }

                        update.mutate(
                            {roomId: room.id, data: {capacity: capacity.data}},
                            {
                                onSuccess: () => {
                                    onSaved();
                                    onClose();
                                },
                                onError: () => toast.error(t('roomCapacity.saveError')),
                            }
                        );
                    }}
                >
                    <Label htmlFor={capacityId}>{t('roomCapacity.label')}</Label>
                    <Input
                        id={capacityId}
                        type="number"
                        min={1}
                        step={1}
                        value={value}
                        aria-invalid={invalid}
                        aria-describedby={invalid ? `${capacityId}-error` : undefined}
                        onChange={(event) => {
                            setValue(event.target.value);
                            setInvalid(false);
                        }}
                    />
                    {invalid && (
                        <p id={`${capacityId}-error`} role="alert">
                            {t('roomCapacity.invalid')}
                        </p>
                    )}
                    <DialogFooter className="mt-4">
                        <Button type="button" variant="outline" onClick={onClose}>
                            {t('actions.cancel')}
                        </Button>
                        <Button type="submit" disabled={update.isPending}>
                            {t('actions.save')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

// ─── Módulos de IA ──────────────────────────────────────────────────────────

function AiModulesSection() {
    const memberQuery = useGetCurrentClinicMember();
    const clinicId = memberQuery.data?.clinicId;
    const canAssign = useCan({has: 'clinic-module:assign'});

    const licenseQuery = useGetCurrentLicense({query: {enabled: !!clinicId}});
    const membersQuery = useListClinicMembers({clinicId: clinicId ?? ''}, {query: {enabled: !!clinicId && canAssign}});

    const setModuleMembers = useSetModuleMembers();

    const [pendingExtraCharge, setPendingExtraCharge] = useState<{
        moduleType: ModuleType;
        clinicMemberIds: string[];
    } | null>(null);

    const professionals = (membersQuery.data ?? []).filter(
        (member) => member.isActive && member.roles.includes('PROFESSIONAL')
    );

    function submitModuleMembers(moduleType: ModuleType, clinicMemberIds: string[], acceptExtraCharge: boolean) {
        setModuleMembers.mutate(
            {moduleType, data: {clinicMemberIds, acceptExtraCharge}},
            {
                onSuccess: () => {
                    setPendingExtraCharge(null);
                    void licenseQuery.refetch();
                },
                onError: (error) => {
                    const detail =
                        error instanceof AxiosError ? (error.response?.data as ApiProblem | undefined)?.detail : null;

                    if (detail === 'clinic_license.extra_seat_confirmation_required') {
                        setPendingExtraCharge({moduleType, clinicMemberIds});

                        return;
                    }

                    toast.error(translateApiError(detail, 'Erro ao atualizar os profissionais liberados.'));
                },
            }
        );
    }

    function handleToggleMember(module: ClinicLicenseModule, memberId: string, enabled: boolean) {
        const nextIds = enabled ? [...module.memberIds, memberId] : module.memberIds.filter((id) => id !== memberId);

        submitModuleMembers(module.type, nextIds, false);
    }

    const isLoading = memberQuery.isLoading || licenseQuery.isLoading;
    const modules = licenseQuery.data?.modules ?? [];

    return (
        <div>
            <PageHeading>
                <h1 className="title">Módulos de IA</h1>
                <p className="sub">Pacotes de IA contratados pela clínica e profissionais liberados para usá-los.</p>
            </PageHeading>

            <FormCard>
                {isLoading && (
                    <SkeletonTabContent>
                        <Skeleton className={skeletonH4W48} />
                        <div className="sk-grid">
                            <Skeleton className={skeletonH10} />
                            <Skeleton className={skeletonH10} />
                        </div>
                    </SkeletonTabContent>
                )}

                {!isLoading && modules.length === 0 && (
                    <Placeholder>
                        <Sparkles size={28} className={placeholderIcon} />
                        <div className="ph-title">Nenhum pacote de IA contratado</div>
                        <div className="ph-sub">
                            Sua clínica ainda não contratou pacotes de IA. Fale com o time comercial para liberar chat
                            clínico, agente autônomo, fichas ou importação de documentos com IA.
                        </div>
                    </Placeholder>
                )}

                {!isLoading &&
                    modules.map((module, index) => (
                        <AiModuleCard
                            key={module.type}
                            module={module}
                            index={index}
                            canAssign={canAssign}
                            professionals={professionals}
                            onToggleMember={handleToggleMember}
                        />
                    ))}
            </FormCard>

            <ConfirmDialog
                opened={!!pendingExtraCharge}
                title="Confirmar vaga extra"
                message={translateApiError(
                    'clinic_license.extra_seat_confirmation_required',
                    'Essa vaga acrescenta uma cobrança extra mensal.'
                )}
                confirmLabel="Confirmar"
                cancelLabel="Cancelar"
                isLoading={setModuleMembers.isPending}
                onConfirm={() => {
                    if (!pendingExtraCharge) return;
                    submitModuleMembers(pendingExtraCharge.moduleType, pendingExtraCharge.clinicMemberIds, true);
                }}
                onCancel={() => setPendingExtraCharge(null)}
            />
        </div>
    );
}

function AiModuleCard({
    module,
    index,
    canAssign,
    professionals,
    onToggleMember,
}: {
    module: ClinicLicenseModule;
    index: number;
    canAssign: boolean;
    professionals: ClinicMember[];
    onToggleMember: (module: ClinicLicenseModule, memberId: string, enabled: boolean) => void;
}) {
    const Icon = MODULE_ICONS[module.type];
    const totalSeats = module.includedSeats + module.extraSeats;

    return (
        <FormSection>
            <div className="sec-head">
                <span className="sec-num">{index + 1}</span>
                <div>
                    <div className={sectionTitle}>{MODULE_LABELS[module.type]}</div>
                    <div className={sectionSub}>
                        {module.memberIds.length} / {totalSeats} vaga(s) usada(s)
                        {module.maxSeats !== null ? ` · máximo ${module.maxSeats}` : ''}
                    </div>
                </div>
                <Icon size={16} className={placeholderIcon} />
            </div>

            {canAssign && (
                <div className="sub-section">
                    <div className="sub-head">
                        Profissionais liberados
                        <span className="sub-tag">{module.memberIds.length} liberado(s)</span>
                    </div>

                    {professionals.length === 0 && (
                        <p className={emptyRowText}>Nenhum profissional ativo na clínica.</p>
                    )}

                    {professionals.length > 0 && (
                        <div className={roomList}>
                            {professionals.map((professional) => {
                                const released = module.memberIds.includes(professional.id);

                                return (
                                    <div
                                        key={professional.id}
                                        className={roomRow}
                                        role="group"
                                        aria-label={professional.displayName ?? professional.id}
                                    >
                                        <span className={roomNameText}>{professional.displayName ?? 'Sem nome'}</span>
                                        <SegmentedControl
                                            value={released ? 'on' : 'off'}
                                            onValueChange={(v) => onToggleMember(module, professional.id, v === 'on')}
                                        >
                                            <SegmentedControlItem value="on">Liberado</SegmentedControlItem>
                                            <SegmentedControlItem value="off">Bloqueado</SegmentedControlItem>
                                        </SegmentedControl>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </FormSection>
    );
}

// ─── Assinatura (subscription self-service) ────────────────────────────────

const PLAN_LABELS: Record<string, string> = {
    STARTER: 'Starter',
    CONSULTORIO: 'Consultório',
    CLINICA: 'Clínica',
    ESPECIALISTA: 'Especialista',
};

const SUBSCRIPTION_STATUS_LABELS: Record<string, string> = {
    ACTIVE: 'Ativa',
    TRIAL: 'Período de teste',
    SUSPENDED: 'Suspensa',
    CANCELLED: 'Cancelada',
};

const SUBSCRIPTION_STATUS_TONE: Record<string, 'ok' | 'warning' | 'danger' | 'neutral'> = {
    ACTIVE: 'ok',
    TRIAL: 'neutral',
    SUSPENDED: 'warning',
    CANCELLED: 'danger',
};

const USAGE_STATUS_TONE: Record<string, 'ok' | 'warning' | 'danger' | 'neutral'> = {
    OK: 'ok',
    WARNING: 'warning',
    EXCEEDED: 'danger',
    NOT_INCLUDED: 'neutral',
};

const USAGE_METRIC_LABELS = {
    docs: 'Documentos',
    chat: 'Mensagens de chat',
    images: 'Imagens clínicas',
    storageHotGb: 'Armazenamento (GB)',
} as const;

const PAYMENT_METHOD_LABELS: Record<string, string> = {
    CREDIT_CARD: 'Cartão de crédito',
    PIX: 'Pix',
    BOLETO: 'Boleto',
};

function formatDate(value: string | null | undefined): string {
    if (!value) return '—';

    return new Date(value).toLocaleDateString('pt-BR');
}

function UsageMetricRow({label, metric}: {label: string; metric: UsageMetricDto}) {
    const tone = USAGE_STATUS_TONE[metric.status] ?? 'neutral';
    const limitText = metric.limit === null ? `${metric.used} (ilimitado)` : `${metric.used} / ${metric.limit}`;

    return (
        <div className={usageRow}>
            <div className={usageRowHead}>
                <span>{label}</span>
                <span>{limitText}</span>
            </div>
            <div className={usageBarTrack}>
                <div className={usageBarFill({tone})} style={{width: `${Math.min(metric.percent, 100)}%`}} />
            </div>
        </div>
    );
}

function SubscriptionSection() {
    const memberQuery = useGetCurrentClinicMember();
    const member = memberQuery.data;
    const memberId = member?.id;
    const isProfessional = member?.roles.includes('PROFESSIONAL') ?? false;

    const subscriptionQuery = useGetSubscription(memberId ?? '', {
        query: {enabled: !!memberId && isProfessional},
    });
    const hasSubscription = subscriptionQuery.isSuccess;

    const usageQuery = useGetMemberUsage(memberId ?? '', {query: {enabled: !!memberId && hasSubscription}});
    const addonsQuery = useGetMemberAddons(memberId ?? '', {query: {enabled: !!memberId && hasSubscription}});
    const catalogQuery = useGetAddonCatalog({query: {enabled: isProfessional}});
    const paymentsQuery = useListPayments(memberId ?? '', {query: {enabled: !!memberId && hasSubscription}});

    const activateSubscription = useActivateSubscription();
    const changePlan = useChangePlan();
    const cancelSubscription = useCancelSubscription();
    const purchaseAddon = usePurchaseAddon();

    const [activatePlan, setActivatePlan] = useState('CONSULTORIO');
    const [activateMethod, setActivateMethod] = useState('PIX');
    const [activateCpfCnpj, setActivateCpfCnpj] = useState('');

    const [newPlan, setNewPlan] = useState('CONSULTORIO');
    const [newMethod, setNewMethod] = useState('PIX');
    const [showChangePlan, setShowChangePlan] = useState(false);
    const [showCancelConfirm, setShowCancelConfirm] = useState(false);
    const [pendingAddon, setPendingAddon] = useState<AddonCatalogItem | null>(null);
    const [pendingQuantity, setPendingQuantity] = useState(1);
    const [pendingMethod, setPendingMethod] = useState('PIX');

    const isLoading = memberQuery.isLoading || (isProfessional && subscriptionQuery.isLoading);

    function handleActivate() {
        if (!memberId) return;

        activateSubscription.mutate(
            {
                memberId,
                data: {
                    planCode: activatePlan as ActivateSubscriptionDto['planCode'],
                    paymentMethod: activateMethod as ActivateSubscriptionDto['paymentMethod'],
                    ...(activateCpfCnpj.trim() ? {cpfCnpj: activateCpfCnpj.trim()} : {}),
                },
            },
            {
                onSuccess: () => {
                    toast.success('Assinatura ativada');
                    void subscriptionQuery.refetch();
                },
                onError: () => toast.error('Erro ao ativar assinatura.'),
            }
        );
    }

    function handleChangePlan() {
        if (!memberId) return;

        changePlan.mutate(
            {
                memberId,
                data: {
                    planCode: newPlan as ChangePaymentPlanDto['planCode'],
                    paymentMethod: newMethod as ChangePaymentPlanDto['paymentMethod'],
                },
            },
            {
                onSuccess: () => {
                    toast.success('Plano alterado');
                    setShowChangePlan(false);
                    void subscriptionQuery.refetch();
                    void usageQuery.refetch();
                },
                onError: () => toast.error('Erro ao alterar plano.'),
            }
        );
    }

    function handleCancel() {
        if (!memberId) return;

        cancelSubscription.mutate(
            {memberId},
            {
                onSuccess: () => {
                    toast.success('Assinatura cancelada');
                    setShowCancelConfirm(false);
                    void subscriptionQuery.refetch();
                },
                onError: () => toast.error('Erro ao cancelar assinatura.'),
            }
        );
    }

    function openAddonConfirm(addon: AddonCatalogItem) {
        setPendingAddon(addon);
        setPendingQuantity(1);
        setPendingMethod('PIX');
    }

    function handleConfirmPurchase() {
        if (!memberId || !pendingAddon) return;

        purchaseAddon.mutate(
            {
                memberId,
                data: {
                    addonCode: pendingAddon.code as PurchaseAddonDto['addonCode'],
                    quantity: pendingQuantity,
                    paymentMethod: pendingMethod as PurchaseAddonDto['paymentMethod'],
                },
            },
            {
                onSuccess: () => {
                    toast.success('Addon adquirido');
                    setPendingAddon(null);
                    void usageQuery.refetch();
                    void addonsQuery.refetch();
                    void paymentsQuery.refetch();
                },
                onError: (error) => {
                    const detail =
                        error instanceof AxiosError ? (error.response?.data as ApiProblem | undefined)?.detail : null;

                    if (detail === 'subscription.no_payment_method') {
                        toast.error('Ative um método de pagamento na sua assinatura antes de comprar addons.');

                        return;
                    }

                    toast.error('Erro ao processar a cobrança do addon.');
                },
            }
        );
    }

    if (!isLoading && !isProfessional) {
        return (
            <div>
                <PageHeading>
                    <h1 className="title">Assinatura</h1>
                    <p className="sub">Plano, uso e cobrança da sua conta profissional.</p>
                </PageHeading>
                <FormCard className={formCardP16}>
                    <Placeholder>
                        <CreditCard size={28} className={placeholderIcon} />
                        <div className="ph-title">Disponível para profissionais</div>
                        <div className="ph-sub">Assinaturas são vinculadas a membros com papel de profissional.</div>
                    </Placeholder>
                </FormCard>
            </div>
        );
    }

    const subscription = subscriptionQuery.data;
    const usage = usageQuery.data;

    return (
        <div>
            <PageHeading>
                <h1 className="title">Assinatura</h1>
                <p className="sub">Plano, uso mensal, addons e histórico de cobrança.</p>
            </PageHeading>

            <FormCard>
                {isLoading ? (
                    <SkeletonTabContent>
                        <Skeleton className={skeletonH4W48} />
                        <div className="sk-grid">
                            <Skeleton className={skeletonH10} />
                            <Skeleton className={skeletonH10} />
                        </div>
                    </SkeletonTabContent>
                ) : (
                    <FormSection>
                        <div className="sec-head">
                            <span className="sec-num">1</span>
                            <div>
                                <div className={sectionTitle}>Plano atual</div>
                                <div className={sectionSub}>Plano ativo da sua conta e opções de cobrança.</div>
                            </div>
                        </div>

                        {!subscription ? (
                            <div className={inlineForm}>
                                <div className={inlineFormField}>
                                    <Label>Plano</Label>
                                    <Select value={activatePlan} onValueChange={setActivatePlan}>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {Object.entries(PLAN_LABELS).map(([code, label]) => (
                                                <SelectItem key={code} value={code}>
                                                    {label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className={inlineFormField}>
                                    <Label>Forma de pagamento</Label>
                                    <Select value={activateMethod} onValueChange={setActivateMethod}>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {Object.entries(PAYMENT_METHOD_LABELS).map(([code, label]) => (
                                                <SelectItem key={code} value={code}>
                                                    {label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className={inlineFormField}>
                                    <Label>CPF/CNPJ (opcional)</Label>
                                    <Input
                                        value={activateCpfCnpj}
                                        onChange={(e) => setActivateCpfCnpj(e.target.value)}
                                    />
                                </div>
                                <Button disabled={activateSubscription.isPending} onClick={handleActivate}>
                                    Ativar assinatura
                                </Button>
                            </div>
                        ) : (
                            <div className={planCard}>
                                <div className={planInfo}>
                                    <span className={planNameText}>
                                        {PLAN_LABELS[subscription.planCode] ?? subscription.planCode}
                                    </span>
                                    <span className={planPeriodText}>
                                        {formatDate(subscription.currentPeriodStart)} –{' '}
                                        {formatDate(subscription.currentPeriodEnd)}
                                    </span>
                                </div>
                                <span
                                    className={statusBadge({
                                        tone: SUBSCRIPTION_STATUS_TONE[subscription.status] ?? 'neutral',
                                    })}
                                >
                                    {SUBSCRIPTION_STATUS_LABELS[subscription.status] ?? subscription.status}
                                </span>
                                <div className={planActions}>
                                    <Button variant="outline" size="sm" onClick={() => setShowChangePlan(true)}>
                                        Trocar plano
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        disabled={subscription.status === 'CANCELLED'}
                                        onClick={() => setShowCancelConfirm(true)}
                                    >
                                        Cancelar assinatura
                                    </Button>
                                </div>
                            </div>
                        )}
                    </FormSection>
                )}
            </FormCard>

            <Dialog open={showChangePlan} onOpenChange={setShowChangePlan}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Trocar plano</DialogTitle>
                    </DialogHeader>
                    <div className={dialogBody}>
                        <div className={inlineFormField}>
                            <Label>Novo plano</Label>
                            <Select value={newPlan} onValueChange={setNewPlan}>
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {Object.entries(PLAN_LABELS).map(([code, label]) => (
                                        <SelectItem key={code} value={code}>
                                            {label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className={inlineFormField}>
                            <Label>Forma de pagamento</Label>
                            <Select value={newMethod} onValueChange={setNewMethod}>
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {Object.entries(PAYMENT_METHOD_LABELS).map(([code, label]) => (
                                        <SelectItem key={code} value={code}>
                                            {label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        {subscription && (
                            <p className={noteText}>
                                A cobrança atual no plano {PLAN_LABELS[subscription.planCode] ?? subscription.planCode}{' '}
                                será cancelada e uma nova cobrança do plano {PLAN_LABELS[newPlan] ?? newPlan} será
                                iniciada no método de pagamento escolhido.
                            </p>
                        )}
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setShowChangePlan(false)}>
                            Cancelar
                        </Button>
                        <Button disabled={changePlan.isPending} onClick={handleChangePlan}>
                            Confirmar troca
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {hasSubscription && (
                <FormCard className={mt4}>
                    <FormSection>
                        <div className="sec-head">
                            <span className="sec-num">2</span>
                            <div>
                                <div className={sectionTitle}>Uso do mês</div>
                                <div className={sectionSub}>Consumo em relação aos limites do seu plano.</div>
                            </div>
                        </div>

                        {!usage ? (
                            <SkeletonTabContent>
                                <Skeleton className={skeletonH10} />
                            </SkeletonTabContent>
                        ) : (
                            <>
                                {usage.isAnyLimitReached && (
                                    <div className={alertBanner}>
                                        Você atingiu o limite de um ou mais recursos do seu plano.
                                    </div>
                                )}
                                <div className={usageGrid}>
                                    <UsageMetricRow label={USAGE_METRIC_LABELS.docs} metric={usage.usage.docs} />
                                    <UsageMetricRow label={USAGE_METRIC_LABELS.chat} metric={usage.usage.chat} />
                                    <UsageMetricRow label={USAGE_METRIC_LABELS.images} metric={usage.usage.images} />
                                    <UsageMetricRow
                                        label={USAGE_METRIC_LABELS.storageHotGb}
                                        metric={usage.usage.storageHotGb}
                                    />
                                </div>
                            </>
                        )}
                    </FormSection>
                </FormCard>
            )}

            {hasSubscription && (
                <FormCard className={mt4}>
                    <FormSection>
                        <div className="sec-head">
                            <span className="sec-num">3</span>
                            <div>
                                <div className={sectionTitle}>Addons</div>
                                <div className={sectionSub}>Aumente os limites do seu plano com recursos extras.</div>
                            </div>
                        </div>

                        <div className="sub-section">
                            <div className="sub-head">
                                <PackagePlus size={14} className="sub-icon" />
                                Catálogo
                            </div>
                            <div className={addonGrid}>
                                {(catalogQuery.data ?? []).map((addon) => (
                                    <div key={addon.code} className={addonCard}>
                                        <span className={addonCardTitle}>{addon.name}</span>
                                        <span className={addonCardPrice}>{formatBRL(addon.priceMonthlyBrl)}/mês</span>
                                        <Button variant="outline" size="sm" onClick={() => openAddonConfirm(addon)}>
                                            Comprar
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="sub-section">
                            <div className="sub-head">
                                Addons ativos
                                <span className="sub-tag">{(addonsQuery.data ?? []).length} ativo(s)</span>
                            </div>
                            {(addonsQuery.data ?? []).length === 0 ? (
                                <p className={emptyRowText}>Nenhum addon ativo no momento.</p>
                            ) : (
                                <div className={addonGrid}>
                                    {(addonsQuery.data ?? []).map((addon) => (
                                        <div key={addon.code} className={addonCard}>
                                            <span className={addonCardTitle}>{addon.name}</span>
                                            <span className={addonCardMeta}>Quantidade: {addon.quantity}</span>
                                            <span className={addonCardMeta}>
                                                Expira em: {formatDate(addon.expiresAt)}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </FormSection>
                </FormCard>
            )}

            {hasSubscription && (
                <FormCard className={mt4}>
                    <FormSection>
                        <div className="sec-head">
                            <span className="sec-num">4</span>
                            <div>
                                <div className={sectionTitle}>Histórico de pagamentos</div>
                                <div className={sectionSub}>
                                    Eventos de cobrança recebidos do provedor de pagamento.
                                </div>
                            </div>
                        </div>

                        {(paymentsQuery.data ?? []).length === 0 ? (
                            <p className={emptyRowText}>Nenhum pagamento registrado ainda.</p>
                        ) : (
                            <table className={dataTable}>
                                <thead>
                                    <tr>
                                        <th>Evento</th>
                                        <th>Valor</th>
                                        <th>Status</th>
                                        <th>Data</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {(paymentsQuery.data ?? []).map((event) => {
                                        // Orval mistypes these nullable primitives as `{[key: string]: unknown} | null`
                                        // (same known codegen issue as the Update*Dto partial-update casts above).
                                        const amount = event.amount as number | null;
                                        const processedAt = event.processedAt as string | null;

                                        return (
                                            <tr key={event.id}>
                                                <td>{event.eventType}</td>
                                                <td>{amount != null ? formatBRL(amount) : '—'}</td>
                                                <td>{event.status}</td>
                                                <td>{formatDate(processedAt ?? event.createdAt)}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        )}
                    </FormSection>
                </FormCard>
            )}

            <ConfirmDialog
                opened={showCancelConfirm}
                title="Cancelar assinatura"
                message="Tem certeza que deseja cancelar sua assinatura? Essa ação encerra a cobrança recorrente."
                confirmLabel="Cancelar assinatura"
                cancelLabel="Voltar"
                danger
                isLoading={cancelSubscription.isPending}
                onConfirm={handleCancel}
                onCancel={() => setShowCancelConfirm(false)}
            />

            <Dialog open={!!pendingAddon} onOpenChange={(o) => !o && setPendingAddon(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Confirmar compra de addon</DialogTitle>
                    </DialogHeader>
                    {pendingAddon && (
                        <div className={dialogBody}>
                            <div className={qtyStepper}>
                                <Label>Quantidade</Label>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={pendingQuantity <= 1}
                                    onClick={() => setPendingQuantity((q) => Math.max(1, q - 1))}
                                >
                                    <Minus size={13} />
                                </Button>
                                <span className={qtyValue}>{pendingQuantity}</span>
                                <Button variant="outline" size="sm" onClick={() => setPendingQuantity((q) => q + 1)}>
                                    <Plus size={13} />
                                </Button>
                            </div>

                            <div className={summaryCard}>
                                <div className={summaryRow}>
                                    <span>{pendingAddon.name}</span>
                                    <span>
                                        {formatBRL(pendingAddon.priceMonthlyBrl)}/mês × {pendingQuantity}
                                    </span>
                                </div>
                                <div className={summaryTotalRow}>
                                    <span>Total mensal</span>
                                    <span>{formatBRL(pendingAddon.priceMonthlyBrl * pendingQuantity)}</span>
                                </div>
                            </div>

                            <div className={inlineFormField}>
                                <Label>Forma de pagamento</Label>
                                <Select value={pendingMethod} onValueChange={setPendingMethod}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Object.entries(PAYMENT_METHOD_LABELS).map(([code, label]) => (
                                            <SelectItem key={code} value={code}>
                                                {label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <p className={noteText}>
                                Uma cobrança de {formatBRL(pendingAddon.priceMonthlyBrl * pendingQuantity)} será gerada
                                no método selecionado e o addon é liberado assim que a cobrança for aceita pelo provedor
                                de pagamento.
                            </p>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setPendingAddon(null)}>
                            Cancelar
                        </Button>
                        <Button disabled={purchaseAddon.isPending} onClick={handleConfirmPurchase}>
                            Confirmar compra
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

// ─── Profile form ─────────────────────────────────────────────────────────────

function ProfileForm() {
    const [tab, setTab] = useState<TabKey>('identity');

    // Server queries
    const userQuery = useGetCurrentUser();
    const user = userQuery.data;

    const profQuery = useSearchProfessionals({
        term: '',
        limit: 1,
        cursor: null,
        sort: null,
    }) as unknown as UseQueryResult<{data: Professional[]; totalCount: number}>;

    const professional = profQuery.data?.data?.[0];

    const updateUser = useUpdateUser();
    const updateProfessional = useUpdateProfessional();
    const changePassword = useChangeUserPassword();

    // ── Identity state ──
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [identityInitialized, setIdentityInitialized] = useState(false);

    if (user && !identityInitialized) {
        setName(user.name ?? '');
        setEmail((user.email as unknown as string) ?? '');
        setIdentityInitialized(true);
    }

    // ── Professional state ──
    const [profession, setProfession] = useState('medico');
    const [specialty, setSpecialty] = useState('');
    const [registryNum, setRegistryNum] = useState('');
    const [registryUf, setRegistryUf] = useState('SP');
    const [proInitialized, setProInitialized] = useState(false);

    if (professional && !proInitialized) {
        const rawSpecialty = professional.specialty ?? '';

        setSpecialty(rawSpecialty);
        setRegistryNum(professional.registrationNumber ?? '');

        if (professional.councilState) setRegistryUf(professional.councilState);

        const isSpeechTherapy =
            professional.professionKind === ProfessionKind.OTHER &&
            (SPECIALTIES.fonoaudiologo ?? []).includes(rawSpecialty);
        const savedProfession = isSpeechTherapy
            ? 'fonoaudiologo'
            : PROFESSIONS.find((p) => p.kind === professional.professionKind)?.value;

        if (savedProfession) setProfession(savedProfession);
        setProInitialized(true);
    }

    // ── Office state ──
    const [officeName, setOfficeName] = useState('');
    const [officePhone, setOfficePhone] = useState('');
    const [officeCep, setOfficeCep] = useState('');
    const [officeStreet, setOfficeStreet] = useState('');
    const [officeNumber, setOfficeNumber] = useState('');
    const [officeComp, setOfficeComp] = useState('');
    const [officeNeigh, setOfficeNeigh] = useState('');
    const [officeCity, setOfficeCity] = useState('');
    const [officeUf, setOfficeUf] = useState('SP');
    const [cepLoading, setCepLoading] = useState(false);

    // ── Security state ──
    const [curPwd, setCurPwd] = useState('');
    const [newPwd, setNewPwd] = useState('');
    const [confirmPwd, setConfirmPwd] = useState('');
    const [showPwd, setShowPwd] = useState(false);

    const pwdStrength = (() => {
        if (!newPwd) return null;
        let s = 0;

        if (newPwd.length >= 8) s++;

        if (/\d/.test(newPwd)) s++;

        if (/[^A-Za-z0-9]/.test(newPwd)) s++;

        if (/[A-Z]/.test(newPwd) && /[a-z]/.test(newPwd)) s++;

        if (s <= 1) return {level: 'weak' as const, label: 'Fraca', pct: 30};

        if (s === 2) return {level: 'med' as const, label: 'Média', pct: 60};

        return {level: 'strong' as const, label: 'Forte', pct: 100};
    })();
    const pwdMatch = !!(newPwd && confirmPwd && newPwd === confirmPwd);
    const canChangePwd = !!(curPwd && newPwd && confirmPwd && pwdMatch && pwdStrength?.level !== 'weak');

    // ── Tab navigation ──
    const tabIdx = PROFILE_TABS.findIndex((t) => t.key === tab);
    const isFirst = tabIdx === 0;
    const isLast = tabIdx === PROFILE_TABS.length - 1;
    const goPrev = () => setTab(PROFILE_TABS[Math.max(0, tabIdx - 1)].key);
    const goNext = () => setTab(PROFILE_TABS[Math.min(PROFILE_TABS.length - 1, tabIdx + 1)].key);

    const tabFilled: Record<TabKey, boolean> = {
        identity: !!(name && email),
        pro: !!(profession && registryNum && registryUf),
        office: !!(officeName || officeCep),
        security: !!curPwd,
    };

    const profDef = PROFESSIONS.find((p) => p.value === profession);
    const specOptions = SPECIALTIES[profession] ?? [];

    // ── Save handlers ──
    const isSaving = updateUser.isPending || updateProfessional.isPending;

    function handleSave() {
        // Professional data (specialty, registration) — no password needed
        if (professional) {
            const dto: UpdateProfessionalInputDto = {
                registrationNumber: registryNum || null,
                specialty: specialty || null,
                specialtyNormalized: null,
                defaultRoomId: professional.defaultRoomId ?? null,
                professionKind: profDef?.kind ?? professional.professionKind,
                council: profDef ? profDef.council : professional.council,
                councilState: registryUf || null,
            };

            updateProfessional.mutate(
                {id: professional.id, data: dto},
                {
                    onSuccess: () =>
                        toast.success('Perfil atualizado', {
                            description: specialty ? `Agente IA: ${specialty}` : 'Alterações salvas.',
                        }),
                    onError: () => toast.error('Erro ao salvar dados profissionais.'),
                }
            );
        } else {
            // No professional record yet — just confirm save of other tabs
            toast.success('Alterações salvas');
        }
    }

    function handleChangePassword() {
        changePassword.mutate(
            {data: {oldPassword: curPwd, newPassword: newPwd}},
            {
                onSuccess: () => {
                    toast.success('Senha alterada com sucesso');
                    setCurPwd('');
                    setNewPwd('');
                    setConfirmPwd('');
                },
                onError: () => toast.error('Erro ao alterar senha. Verifique a senha atual.'),
            }
        );
    }

    const isLoading = userQuery.isLoading || profQuery.isLoading;

    return (
        <div>
            <ProfileHeader>
                <PageHeading>
                    <h1 className="title">Perfil do profissional</h1>
                    <p className="sub">
                        Seus dados profissionais são usados para personalizar o sistema e selecionar o agente de IA
                        adequado para seus atendimentos.
                    </p>
                </PageHeading>
            </ProfileHeader>

            <FormCard>
                {/* Tab bar */}
                <TabList>
                    {PROFILE_TABS.map((t, _i) => {
                        const active = t.key === tab;
                        const filled = tabFilled[t.key] && !active;
                        const Icon = t.icon;

                        return (
                            <button
                                type="button"
                                key={t.key}
                                className={tabButton({active})}
                                onClick={() => setTab(t.key)}
                            >
                                <span className={tabNum({active, filled})}>{filled ? <Check size={10} /> : t.num}</span>
                                <Icon size={14} className={shrink0} />
                                <span>{t.label}</span>
                            </button>
                        );
                    })}
                </TabList>

                {/* Tab content */}
                {isLoading ? (
                    <SkeletonTabContent>
                        <Skeleton className={skeletonH4W48} />
                        <div className="sk-grid">
                            <Skeleton className={skeletonH10} />
                            <Skeleton className={skeletonH10} />
                        </div>
                    </SkeletonTabContent>
                ) : (
                    <>
                        {/* ─── 1. Identity ─── */}
                        {tab === 'identity' && (
                            <FormSection>
                                <div className="sec-head">
                                    <span className="sec-num">1</span>
                                    <div>
                                        <div className={sectionTitle}>Foto e identidade</div>
                                        <div className={sectionSub}>
                                            Como você aparece no sistema e suas credenciais de acesso.
                                        </div>
                                    </div>
                                </div>

                                {/* Photo */}
                                <div className="photo-row">
                                    <div className="circle">
                                        <span className="initials">
                                            {name
                                                ? name
                                                      .split(' ')
                                                      .map((w) => w[0])
                                                      .slice(0, 2)
                                                      .join('')
                                                      .toUpperCase()
                                                : '—'}
                                        </span>
                                    </div>
                                    <div className="photo-actions">
                                        <Button variant="outline" size="sm">
                                            <Camera size={13} />
                                            Alterar foto
                                        </Button>
                                        <p className="photo-hint">JPG ou PNG · até 5 MB · proporção 1:1</p>
                                    </div>
                                </div>

                                <div className="grid-12">
                                    <Field label="Nome completo" required span={6}>
                                        <Input
                                            placeholder="Nome completo"
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                        />
                                    </Field>
                                    <Field label="E-mail" required span={6} hint="É o e-mail de acesso ao sistema.">
                                        <Input
                                            type="email"
                                            placeholder="seu@email.com"
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                        />
                                    </Field>
                                </div>
                            </FormSection>
                        )}

                        {/* ─── 2. Professional data ─── */}
                        {tab === 'pro' && (
                            <FormSection>
                                <div className="sec-head">
                                    <span className="sec-num">2</span>
                                    <div>
                                        <div className={sectionTitle}>Dados profissionais</div>
                                        <div className={sectionSub}>
                                            Definem sua identidade clínica e o agente de IA usado nos atendimentos.
                                        </div>
                                    </div>
                                </div>

                                <div className="grid-12">
                                    <Field label="Profissão" required span={6}>
                                        <Select
                                            value={profession}
                                            onValueChange={(val) => {
                                                setProfession(val);
                                                setSpecialty(SPECIALTIES[val]?.[0] ?? '');
                                            }}
                                        >
                                            <SelectTrigger>
                                                <SelectValue placeholder="Selecione…" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {PROFESSIONS.map((p) => (
                                                    <SelectItem key={p.value} value={p.value}>
                                                        {p.label}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </Field>

                                    <Field
                                        label="Especialidade"
                                        required={specOptions.length > 0}
                                        optional={specOptions.length === 0}
                                        span={6}
                                    >
                                        {specOptions.length > 0 ? (
                                            <Select value={specialty} onValueChange={setSpecialty}>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Selecione…" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {specOptions.map((s) => (
                                                        <SelectItem key={s} value={s}>
                                                            {s}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        ) : (
                                            <Input
                                                placeholder="Ex.: Acupuntura"
                                                value={specialty}
                                                onChange={(e) => setSpecialty(e.target.value)}
                                            />
                                        )}
                                    </Field>

                                    <Field
                                        label={`Número de registro · ${profDef?.registry ?? 'Registro'}`}
                                        required
                                        span={8}
                                    >
                                        <Input
                                            className={monoInput}
                                            placeholder={profDef?.registry === 'CRM' ? 'Ex.: 84321' : 'Número'}
                                            value={registryNum}
                                            onChange={(e) => setRegistryNum(e.target.value)}
                                        />
                                    </Field>

                                    <Field label="Estado" required span={4}>
                                        <Select value={registryUf} onValueChange={setRegistryUf}>
                                            <SelectTrigger>
                                                <SelectValue placeholder="UF" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {UFS.map((u, i) => (
                                                    <SelectItem key={`${u}-${i}`} value={u}>
                                                        {u}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </Field>
                                </div>

                                {/* AI nudge */}
                                <div className="ai-nudge">
                                    <Sparkles size={14} className="ai-icon" />
                                    <div>
                                        <div className="ai-title">
                                            <span className="ai-badge">IA</span>
                                            Agente clínico ativo:{' '}
                                            <span className="agent-name">{specialty || 'Clínica geral'}</span>
                                        </div>
                                        <p className="ai-sub">
                                            Profissão e especialidade definem qual agente de IA é ativado no chat
                                            clínico dos pacientes. Revise se o agente exibido não corresponder à sua
                                            atuação.
                                        </p>
                                    </div>
                                </div>
                            </FormSection>
                        )}

                        {/* ─── 3. Office ─── */}
                        {tab === 'office' && (
                            <FormSection>
                                <div className="sec-head">
                                    <span className="sec-num">3</span>
                                    <div>
                                        <div className={sectionTitle}>Dados do consultório</div>
                                        <div className={sectionSub}>
                                            Informações do local de atendimento — todos os campos são opcionais.
                                        </div>
                                    </div>
                                </div>

                                <div className="grid-12">
                                    <Field label="Nome do consultório ou clínica" optional span={8}>
                                        <Input
                                            placeholder="Ex.: Clínica Espaço Saúde"
                                            value={officeName}
                                            onChange={(e) => setOfficeName(e.target.value)}
                                        />
                                    </Field>
                                    <Field label="Telefone de contato" optional span={4}>
                                        <Input
                                            className={monoInput}
                                            placeholder="(00) 0000-0000"
                                            value={officePhone}
                                            onChange={(e) => setOfficePhone(e.target.value)}
                                        />
                                    </Field>
                                    <Field
                                        label="CEP"
                                        optional
                                        span={3}
                                        hint={cepLoading ? 'Buscando endereço…' : 'Preenche os demais campos.'}
                                    >
                                        <Input
                                            className={monoInput}
                                            placeholder="00000-000"
                                            value={officeCep}
                                            onChange={(e) => {
                                                setOfficeCep(e.target.value);

                                                if (e.target.value.replace(/\D/g, '').length === 8) {
                                                    setCepLoading(true);
                                                    setTimeout(() => setCepLoading(false), 700);
                                                }
                                            }}
                                        />
                                    </Field>
                                    <Field label="Logradouro" optional span={6}>
                                        <Input
                                            placeholder="Rua, avenida, travessa…"
                                            value={officeStreet}
                                            onChange={(e) => setOfficeStreet(e.target.value)}
                                            disabled={cepLoading}
                                        />
                                    </Field>
                                    <Field label="Número" optional span={3}>
                                        <Input
                                            className={monoInput}
                                            placeholder="123"
                                            value={officeNumber}
                                            onChange={(e) => setOfficeNumber(e.target.value)}
                                        />
                                    </Field>
                                    <Field label="Complemento" optional span={4}>
                                        <Input
                                            placeholder="Sala, conj., bloco"
                                            value={officeComp}
                                            onChange={(e) => setOfficeComp(e.target.value)}
                                        />
                                    </Field>
                                    <Field label="Bairro" optional span={4}>
                                        <Input
                                            placeholder="Bairro"
                                            value={officeNeigh}
                                            onChange={(e) => setOfficeNeigh(e.target.value)}
                                            disabled={cepLoading}
                                        />
                                    </Field>
                                    <Field label="Cidade" optional span={3}>
                                        <Input
                                            placeholder="Cidade"
                                            value={officeCity}
                                            onChange={(e) => setOfficeCity(e.target.value)}
                                            disabled={cepLoading}
                                        />
                                    </Field>
                                    <Field label="UF" optional span={1}>
                                        <Select value={officeUf} onValueChange={setOfficeUf} disabled={cepLoading}>
                                            <SelectTrigger>
                                                <SelectValue placeholder="—" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {UFS.map((u, i) => (
                                                    <SelectItem key={`${u}-${i}`} value={u}>
                                                        {u}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </Field>
                                </div>
                            </FormSection>
                        )}

                        {/* ─── 4. Security ─── */}
                        {tab === 'security' && (
                            <FormSection>
                                <div className="sec-head">
                                    <span className="sec-num">4</span>
                                    <div>
                                        <div className={sectionTitle}>Segurança e acesso</div>
                                        <div className={sectionSub}>
                                            Gerenciamento das credenciais e sessões abertas.
                                        </div>
                                    </div>
                                </div>

                                {/* Change password */}
                                <div className="sub-section">
                                    <div className="sub-head">
                                        <KeyRound size={14} className="sub-icon" />
                                        Redefinir senha
                                    </div>
                                    <div className="grid-12">
                                        <Field label="Senha atual" required span={4}>
                                            <div className="pwd-wrap">
                                                <Input
                                                    type={showPwd ? 'text' : 'password'}
                                                    placeholder="••••••••"
                                                    value={curPwd}
                                                    onChange={(e) => setCurPwd(e.target.value)}
                                                    className={pr10}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setShowPwd((v) => !v)}
                                                    className="reveal"
                                                    aria-label={showPwd ? 'Ocultar senha' : 'Mostrar senha'}
                                                >
                                                    {showPwd ? '🙈' : '👁'}
                                                </button>
                                            </div>
                                        </Field>

                                        <Field
                                            label="Nova senha"
                                            required
                                            span={4}
                                            hint="Use pelo menos 8 caracteres, com uma letra maiúscula, uma minúscula, um número e um símbolo."
                                        >
                                            <Input
                                                type={showPwd ? 'text' : 'password'}
                                                placeholder="••••••••"
                                                value={newPwd}
                                                onChange={(e) => setNewPwd(e.target.value)}
                                            />
                                            {pwdStrength && (
                                                <div className="pwd-meter">
                                                    <div className="pwd-bar">
                                                        <div
                                                            className={pwdBarFill({level: pwdStrength.level})}
                                                            style={{width: `${pwdStrength.pct}%`}}
                                                        />
                                                    </div>
                                                    <span className={pwdLabel({level: pwdStrength.level})}>
                                                        {pwdStrength.label}
                                                    </span>
                                                </div>
                                            )}
                                        </Field>

                                        <Field
                                            label="Confirmar nova senha"
                                            required
                                            span={4}
                                            error={confirmPwd && !pwdMatch ? 'As senhas não coincidem' : undefined}
                                        >
                                            <Input
                                                type={showPwd ? 'text' : 'password'}
                                                placeholder="••••••••"
                                                value={confirmPwd}
                                                onChange={(e) => setConfirmPwd(e.target.value)}
                                                className={confirmPwd && !pwdMatch ? 'border-(--color-warning)' : ''}
                                            />
                                        </Field>
                                    </div>
                                    <div className={mt4}>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            disabled={!canChangePwd || changePassword.isPending}
                                            onClick={handleChangePassword}
                                        >
                                            <KeyRound size={13} />
                                            {changePassword.isPending ? 'Alterando…' : 'Alterar senha'}
                                        </Button>
                                    </div>
                                </div>

                                {/* Sessions */}
                                <div className="sub-section">
                                    <div className="sub-head">
                                        <MonitorSmartphone size={14} className="sub-icon" />
                                        Sessões ativas
                                        <span className="sub-tag">3 sessões</span>
                                    </div>
                                    <div className="session-list">
                                        <SessionRow
                                            current
                                            device="MacBook Pro"
                                            os="macOS · Chrome"
                                            loc="São Paulo, SP"
                                            when="Agora"
                                        />
                                        <SessionRow
                                            device="iPhone 15"
                                            os="iOS · Safari"
                                            loc="São Paulo, SP"
                                            when="Há 2 horas"
                                        />
                                        <SessionRow
                                            device="iPad Air"
                                            os="iPadOS · App"
                                            loc="Campinas, SP"
                                            when="Ontem, 18:42"
                                        />
                                    </div>
                                    <div className={mt4}>
                                        <Button variant="outline" size="sm">
                                            <LogOut size={13} />
                                            Encerrar todas as outras sessões
                                        </Button>
                                    </div>
                                </div>
                            </FormSection>
                        )}
                    </>
                )}
            </FormCard>

            {/* Footer */}
            <FooterBar>
                <div className="meta">
                    <Lock size={11} />
                    <span>Dados criptografados em repouso · LGPD</span>
                    <span className="step">
                        Etapa {tabIdx + 1} de {PROFILE_TABS.length}
                    </span>
                </div>
                <div className="actions">
                    <Button variant="outline" onClick={() => window.history.back()}>
                        Cancelar
                    </Button>
                    {!isFirst && (
                        <Button variant="outline" onClick={goPrev}>
                            <ChevronLeft size={14} />
                            Voltar
                        </Button>
                    )}
                    {!isLast && (
                        <Button onClick={goNext}>
                            Avançar
                            <ChevronRight size={14} />
                        </Button>
                    )}
                    {isLast && (
                        <Button onClick={handleSave} disabled={isSaving}>
                            <Check size={14} />
                            {isSaving ? 'Salvando…' : 'Salvar alterações'}
                        </Button>
                    )}
                </div>
            </FooterBar>
        </div>
    );
}

// ─── Shared sub-components ───────────────────────────────────────────────────

function Field({
    label,
    children,
    span = 6,
    required,
    optional,
    hint,
    error,
}: {
    label: string;
    children: ReactNode;
    span?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
    required?: boolean;
    optional?: boolean;
    hint?: string;
    error?: string;
}) {
    const id = useId();

    return (
        <div className={gridSpan(span)}>
            <Label htmlFor={id} className={fieldLabel}>
                {label}
                {required && <span className={fieldRequired}>*</span>}
                {optional && <span className={fieldOptional}>(opcional)</span>}
            </Label>
            <div id={id}>{children}</div>
            {hint && !error && <p className={fieldHint}>{hint}</p>}
            {error && <p className={fieldError}>{error}</p>}
        </div>
    );
}

function SessionRow({
    current,
    device,
    os,
    loc,
    when,
}: {
    current?: boolean;
    device: string;
    os: string;
    loc: string;
    when: string;
}) {
    const isPhone = device.includes('iPhone') || device.includes('iPad');
    const Icon = isPhone ? Smartphone : Laptop;

    return (
        <div className={sessionRow({current})}>
            <div className="session-icon">
                <Icon size={17} />
            </div>
            <div className="session-name-cell">
                <div className={sessionDevice}>
                    {device}
                    {current && <span className={sessionBadge}>Esta sessão</span>}
                </div>
                <div className={sessionSub}>
                    {os} · {loc}
                </div>
            </div>
            <div className={sessionWhen}>{when}</div>
            {!current && (
                <Button variant="ghost" size="sm" className={sessionEndBtn}>
                    <LogOut size={13} />
                    Encerrar
                </Button>
            )}
        </div>
    );
}
