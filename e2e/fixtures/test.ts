import {test as base} from '@playwright/test';
import {login} from '@lib/auth';
import {
    createTestClinicMember,
    createTestMemberBlock,
    createTestPatient,
    createTestPatients,
    createTestProfessional,
    createTestProfessionals,
    createTestRoom,
    createTestUser,
    createTestUsers,
    createTestWorkingHours,
    getPrismaClient,
    setClinicRoomManagementEnabled,
    type CreateClinicMemberEntry,
    type CreatedClinicMember,
    type CreatedProfessional,
    type CreateProfessionalEntry,
} from '@lib/factories';
import {SignInPage} from '@pages/auth/sign-in-page';
import {AppointmentListPage} from '@pages/appointment/appointment-list-page';
import {DashboardPage} from '@pages/dashboard/dashboard-page';
import {PatientDetailPage} from '@pages/patient/patient-detail-page';
import {PatientEditPage} from '@pages/patient/patient-edit-page';
import {PatientFormsPage} from '@pages/patient/patient-forms-page';
import {PatientListPage} from '@pages/patient/patient-list-page';
import {PatientNewPage} from '@pages/patient/patient-new-page';
import {RecordDetailPage} from '@pages/record/record-detail-page';
import {RecordNewPage} from '@pages/record/record-new-page';
import {ReceptionPage} from '@pages/reception/reception-page';
import {SettingsPage} from '@pages/settings/settings-page';
import {TeamDetailPage} from '@pages/team/team-detail-page';
import {TeamListPage} from '@pages/team/team-list-page';
import {AgendaScheduleEditorComponent} from '@components/agenda-schedule-editor/agenda-schedule-editor-component';
import {SidebarComponent} from '@components/sidebar/sidebar-component';

export {expect} from '@playwright/test';

type CreateAuthenticatedProfessionalOptions = CreateProfessionalEntry & {autoLogin?: boolean};
type CreateAuthenticatedClinicMemberOptions = CreateClinicMemberEntry & {autoLogin?: boolean};

type CustomFixtures = {
    // Infra
    db: ReturnType<typeof getPrismaClient>;
    isSmallScreen: boolean;
    isMediumScreen: boolean;
    isLargeScreen: boolean;

    // Factories
    createUser: typeof createTestUser;
    createUsers: typeof createTestUsers;
    createProfessional: typeof createTestProfessional;
    createProfessionals: typeof createTestProfessionals;
    createPatient: typeof createTestPatient;
    createPatients: typeof createTestPatients;
    createAuthenticatedProfessional: (
        options?: CreateAuthenticatedProfessionalOptions
    ) => Promise<CreatedProfessional>;
    createClinicMember: typeof createTestClinicMember;
    createAuthenticatedClinicMember: (
        options: CreateAuthenticatedClinicMemberOptions
    ) => Promise<CreatedClinicMember>;
    createWorkingHours: typeof createTestWorkingHours;
    createMemberBlock: typeof createTestMemberBlock;
    createRoom: typeof createTestRoom;
    setClinicRoomManagementEnabled: typeof setClinicRoomManagementEnabled;

    // Page Objects
    signInPage: SignInPage;
    dashboardPage: DashboardPage;
    appointmentListPage: AppointmentListPage;
    receptionPage: ReceptionPage;
    patientListPage: PatientListPage;
    patientNewPage: PatientNewPage;
    patientDetailPage: PatientDetailPage;
    patientEditPage: PatientEditPage;
    recordNewPage: RecordNewPage;
    patientFormsPage: PatientFormsPage;
    recordDetailPage: RecordDetailPage;
    settingsPage: SettingsPage;
    teamListPage: TeamListPage;
    teamDetailPage: TeamDetailPage;

    // Components
    sidebar: SidebarComponent;
    agendaScheduleEditor: AgendaScheduleEditorComponent;
};

export const test = base.extend<CustomFixtures>({
    db: async ({}, use) => {
        await use(getPrismaClient());
    },
    isSmallScreen: async ({viewport}, use) => {
        await use(viewport ? viewport.width < 640 : false);
    },
    isMediumScreen: async ({viewport}, use) => {
        await use(viewport ? viewport.width >= 640 && viewport.width < 1024 : false);
    },
    isLargeScreen: async ({viewport}, use) => {
        await use(viewport ? viewport.width >= 1024 : false);
    },

    createUser: async ({}, use) => {
        await use(createTestUser);
    },
    createUsers: async ({}, use) => {
        await use(createTestUsers);
    },
    createProfessional: async ({}, use) => {
        await use(createTestProfessional);
    },
    createProfessionals: async ({}, use) => {
        await use(createTestProfessionals);
    },
    createPatient: async ({}, use) => {
        await use(createTestPatient);
    },
    createPatients: async ({}, use) => {
        await use(createTestPatients);
    },

    createAuthenticatedProfessional: async ({page}, use) => {
        const factory = async (options: CreateAuthenticatedProfessionalOptions = {}) => {
            const {autoLogin = true, ...entry} = options;
            const professional = await createTestProfessional({
                ...entry,
                user: {globalRole: 'OWNER', ...(entry.user ?? {})},
            });

            if (autoLogin) {
                await login(page, {
                    username: professional.user.username,
                    password: professional.user.password,
                    professionalId: professional.id,
                });
            }

            return professional;
        };

        await use(factory);
    },

    createClinicMember: async ({}, use) => {
        await use(createTestClinicMember);
    },

    createAuthenticatedClinicMember: async ({page}, use) => {
        const factory = async (options: CreateAuthenticatedClinicMemberOptions) => {
            const {autoLogin = true, ...entry} = options;
            const member = await createTestClinicMember(entry);

            if (autoLogin) {
                await login(page, {
                    username: member.user.username,
                    password: member.user.password,
                });
            }

            return member;
        };

        await use(factory);
    },

    createWorkingHours: async ({}, use) => {
        await use(createTestWorkingHours);
    },
    createMemberBlock: async ({}, use) => {
        await use(createTestMemberBlock);
    },
    createRoom: async ({}, use) => {
        await use(createTestRoom);
    },
    setClinicRoomManagementEnabled: async ({}, use) => {
        await use(setClinicRoomManagementEnabled);
    },

    signInPage: async ({page}, use) => {
        await use(new SignInPage(page));
    },
    dashboardPage: async ({page}, use) => {
        await use(new DashboardPage(page));
    },
    appointmentListPage: async ({page}, use) => {
        await use(new AppointmentListPage(page));
    },
    receptionPage: async ({page}, use) => {
        await use(new ReceptionPage(page));
    },
    patientListPage: async ({page}, use) => {
        await use(new PatientListPage(page));
    },
    patientNewPage: async ({page}, use) => {
        await use(new PatientNewPage(page));
    },
    patientDetailPage: async ({page}, use) => {
        await use(new PatientDetailPage(page));
    },
    patientEditPage: async ({page}, use) => {
        await use(new PatientEditPage(page));
    },
    patientFormsPage: async ({page}, use) => {
        await use(new PatientFormsPage(page));
    },
    recordNewPage: async ({page}, use) => {
        await use(new RecordNewPage(page));
    },
    recordDetailPage: async ({page}, use) => {
        await use(new RecordDetailPage(page));
    },
    settingsPage: async ({page}, use) => {
        await use(new SettingsPage(page));
    },
    teamListPage: async ({page}, use) => {
        await use(new TeamListPage(page));
    },
    teamDetailPage: async ({page}, use) => {
        await use(new TeamDetailPage(page));
    },

    sidebar: async ({page}, use) => {
        await use(new SidebarComponent(page));
    },
    agendaScheduleEditor: async ({page}, use) => {
        await use(new AgendaScheduleEditorComponent(page));
    },
});
