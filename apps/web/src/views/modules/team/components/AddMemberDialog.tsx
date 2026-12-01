import {useState} from 'react';
import {
    AxiosError,
    useCreateClinicMemberAccount,
    useInviteClinicMemberByEmail,
    type ApiProblem,
} from '@agenda-app/client';
import {zodResolver} from '@hookform/resolvers/zod';
import {Controller, useForm} from 'react-hook-form';
import {useTranslation} from 'react-i18next';
import {toast} from 'sonner';
import {z} from 'zod';
import {Button} from '@/components/ui/componentes/button';
import {Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle} from '@/components/ui/componentes/dialog';
import {Input} from '@/components/ui/componentes/input';
import {Label} from '@/components/ui/componentes/label';
import {formBody, formField, formFooter, formHint, roleChip, roleChipRow} from './AddMemberDialog.styles';

export type AddMemberMode = 'create' | 'link';

interface AddMemberDialogProps {
    mode: AddMemberMode;
    canAssignOwner: boolean;
    onClose: () => void;
    onCreated: () => void;
}

const ROLES = ['OWNER', 'ADMIN', 'PROFESSIONAL', 'SECRETARY', 'VIEWER'] as const;
const MEMBER_COLORS = ['#4F81BD', '#8E6FCE', '#4FA37D', '#D98E4A', '#C25B6B', '#4A9BB0'];
const USERNAME_PATTERN = /^(?!.*\.\.)(?!.*\.$)\w[\w.-]{0,29}$/i;
const EXTRA_SEAT_CONFIRMATION = 'clinic_license.extra_seat_confirmation_required';

const ERROR_TRANSLATIONS: Record<string, string> = {
    'clinic_license.seat_limit_reached': 'errors.clinic_license.seat_limit_reached',
    'clinic_team.account_not_found': 'team.errors.accountNotFound',
    'clinic_team.already_member': 'team.errors.alreadyMember',
    'clinic_team.email_in_use': 'team.errors.emailInUse',
    'clinic_team.owner_role_forbidden': 'team.errors.ownerRoleForbidden',
    'clinic_team.username_in_use': 'team.errors.usernameInUse',
};

function randomMemberColor(): string {
    return MEMBER_COLORS[Math.floor(Math.random() * MEMBER_COLORS.length)] ?? MEMBER_COLORS[0];
}

export function AddMemberDialog({mode, canAssignOwner, onClose, onCreated}: AddMemberDialogProps) {
    const {t} = useTranslation();
    const creating = mode === 'create';
    const schema = z.object({
        name: creating ? z.string().trim().min(1, t('team.validation.name')) : z.string(),
        username: creating ? z.string().trim().regex(USERNAME_PATTERN, t('team.validation.username')) : z.string(),
        email: z.string().trim().email(t('team.validation.email')),
        roles: z.array(z.enum(ROLES)).min(1, t('team.validation.roles')),
    });

    type FormValues = z.infer<typeof schema>;
    type Step =
        | {kind: 'form'}
        | {kind: 'confirmCharge'; values: FormValues}
        | {kind: 'activation'; url: string; username: string};

    const [step, setStep] = useState<Step>({kind: 'form'});
    const [errorKey, setErrorKey] = useState<string | null>(null);
    const createAccount = useCreateClinicMemberAccount({mutation: {gcTime: 0}});
    const linkAccount = useInviteClinicMemberByEmail();
    const isPending = createAccount.isPending || linkAccount.isPending;
    const {
        control,
        register,
        handleSubmit,
        formState: {errors},
    } = useForm<FormValues>({
        resolver: zodResolver(schema),
        defaultValues: {name: '', username: '', email: '', roles: []},
    });

    async function submit(values: FormValues, acceptExtraCharge: boolean) {
        setErrorKey(null);

        const {roles, email, name, username} = values;
        const access = {email, roles, acceptExtraCharge, color: randomMemberColor()};

        try {
            if (creating) {
                const {activationUrl} = await createAccount.mutateAsync({data: {...access, name, username}});

                if (activationUrl) {
                    createAccount.reset();
                    setStep({kind: 'activation', url: activationUrl, username});
                    onCreated();

                    return;
                }
            } else {
                await linkAccount.mutateAsync({data: access});
            }

            toast.success(t(creating ? 'team.accountCreated' : 'team.accountLinked'));
            onCreated();
            onClose();
        } catch (error) {
            const detail =
                error instanceof AxiosError ? (error.response?.data as ApiProblem | undefined)?.detail : undefined;

            if (detail === EXTRA_SEAT_CONFIRMATION && !acceptExtraCharge) {
                setStep({kind: 'confirmCharge', values});

                return;
            }

            setStep({kind: 'form'});
            setErrorKey((detail && ERROR_TRANSLATIONS[detail]) || 'team.errors.saveFailed');
        }
    }

    async function copyActivation(url: string) {
        try {
            await navigator.clipboard.writeText(url);
            toast.success(t('team.activation.copied'));
        } catch {
            toast.error(t('team.activation.copyFailed'));
        }
    }

    function close() {
        if (!isPending) onClose();
    }

    const actionLabel = t(creating ? 'team.createAccount' : 'team.linkAccount');
    const submitLabel = creating ? 'team.generateAccess' : 'team.linkAccount';
    const fields = creating ? (['name', 'username', 'email'] as const) : (['email'] as const);

    return (
        <Dialog open onOpenChange={(open) => !open && close()}>
            <DialogContent>
                {step.kind === 'activation' && (
                    <>
                        <DialogHeader>
                            <DialogTitle>{t('team.activation.title')}</DialogTitle>
                            <DialogDescription>
                                {t('team.activation.description', {username: step.username})}
                            </DialogDescription>
                        </DialogHeader>
                        <div className={formField}>
                            <Label htmlFor="team-activation-url">{t('team.activation.link')}</Label>
                            <Input
                                id="team-activation-url"
                                value={step.url}
                                readOnly
                                onFocus={(event) => event.currentTarget.select()}
                            />
                        </div>
                        <div className={formFooter}>
                            <Button variant="outline" onClick={close}>
                                {t('team.done')}
                            </Button>
                            <Button onClick={() => void copyActivation(step.url)}>{t('team.activation.copy')}</Button>
                        </div>
                    </>
                )}
                {step.kind === 'confirmCharge' && (
                    <>
                        <DialogHeader>
                            <DialogTitle>{t('team.extraSeat.title')}</DialogTitle>
                            <DialogDescription>
                                {t('errors.clinic_license.extra_seat_confirmation_required')}
                            </DialogDescription>
                        </DialogHeader>
                        <div className={formFooter}>
                            <Button variant="outline" disabled={isPending} onClick={() => setStep({kind: 'form'})}>
                                {t('team.back')}
                            </Button>
                            <Button disabled={isPending} onClick={() => void submit(step.values, true)}>
                                {t(isPending ? 'team.saving' : 'team.extraSeat.confirm')}
                            </Button>
                        </div>
                    </>
                )}
                {step.kind === 'form' && (
                    <>
                        <DialogHeader>
                            <DialogTitle>{actionLabel}</DialogTitle>
                            <DialogDescription>
                                {t(creating ? 'team.createDescription' : 'team.linkDescription')}
                            </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={handleSubmit((values) => submit(values, false))} noValidate>
                            <div className={formBody}>
                                {fields.map((field) => (
                                    <div className={formField} key={field}>
                                        <Label htmlFor={`team-${field}`}>{t(`team.${field}`)}</Label>
                                        <Input
                                            id={`team-${field}`}
                                            type={field === 'email' ? 'email' : 'text'}
                                            autoComplete="off"
                                            readOnly={isPending}
                                            aria-invalid={!!errors[field]}
                                            {...register(field)}
                                        />
                                        {errors[field] && (
                                            <span className={formHint} role="alert">
                                                {errors[field]?.message}
                                            </span>
                                        )}
                                    </div>
                                ))}
                                <fieldset className={formField} disabled={isPending}>
                                    <legend>{t('team.role')}</legend>
                                    <Controller
                                        control={control}
                                        name="roles"
                                        render={({field}) => (
                                            <div className={roleChipRow}>
                                                {ROLES.filter((role) => role !== 'OWNER' || canAssignOwner).map(
                                                    (role) => {
                                                        const active = field.value.includes(role);

                                                        return (
                                                            <button
                                                                key={role}
                                                                type="button"
                                                                aria-pressed={active}
                                                                className={roleChip({active})}
                                                                onClick={() =>
                                                                    field.onChange(
                                                                        active
                                                                            ? field.value.filter(
                                                                                  (item) => item !== role
                                                                              )
                                                                            : [...field.value, role]
                                                                    )
                                                                }
                                                            >
                                                                {t(`team.roles.${role}`)}
                                                            </button>
                                                        );
                                                    }
                                                )}
                                            </div>
                                        )}
                                    />
                                    {errors.roles && (
                                        <span className={formHint} role="alert">
                                            {errors.roles.message}
                                        </span>
                                    )}
                                </fieldset>
                                {errorKey && <p role="alert">{t(errorKey)}</p>}
                            </div>
                            <div className={formFooter}>
                                <Button type="button" variant="outline" disabled={isPending} onClick={close}>
                                    {t('team.cancel')}
                                </Button>
                                <Button type="submit" disabled={isPending}>
                                    {t(isPending ? 'team.saving' : submitLabel)}
                                </Button>
                            </div>
                        </form>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
