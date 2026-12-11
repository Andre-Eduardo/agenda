import {useId, useState} from 'react';
import {
    type DayPeriod,
    getListWaitlistOpeningsQueryKey,
    getListWaitlistQueryKey,
    useCreateWaitlistEntry,
    useListManageableProfessionals,
} from '@agenda-app/client';
import {useQueryClient} from '@tanstack/react-query';
import {useTranslation} from 'react-i18next';
import {toast} from 'sonner';
import {Button} from '@/components/ui/componentes/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/componentes/dialog';
import {Input} from '@/components/ui/componentes/input';
import {Label} from '@/components/ui/componentes/label';
import {NativeSelect} from '@/components/ui/componentes/native-select';
import {Textarea} from '@/components/ui/componentes/textarea';
import {apiErrorMessage} from '@/views/modules/recovery/utils';
import {PERIODS, WEEKDAYS, toggle, weekdayLabel} from '../utils';
import styles from './styles.module.css';

/** Coloca o paciente na lista de espera com profissional, dias, períodos e data mínima (F09). */
export function AddToWaitlistDialog({
    patientId,
    patientName,
    onClose,
}: {
    patientId: string;
    patientName: string;
    onClose: () => void;
}) {
    const {t, i18n} = useTranslation();
    const formId = useId();
    const queryClient = useQueryClient();
    const professionals = useListManageableProfessionals();
    const create = useCreateWaitlistEntry();
    const [memberId, setMemberId] = useState('');
    const [weekdays, setWeekdays] = useState<number[]>([]);
    const [periods, setPeriods] = useState<DayPeriod[]>([]);
    const [earliestDate, setEarliestDate] = useState('');
    const [note, setNote] = useState('');
    const active = (professionals.data ?? []).filter((member) => member.isActive);

    const submit = async () => {
        try {
            await create.mutateAsync({
                data: {
                    patientId,
                    professionalMemberId: memberId || null,
                    weekdays,
                    periods,
                    earliestDate: earliestDate || null,
                    note: note.trim() || null,
                },
            });
            await Promise.all([
                queryClient.invalidateQueries({queryKey: getListWaitlistQueryKey()}),
                queryClient.invalidateQueries({queryKey: getListWaitlistOpeningsQueryKey()}),
            ]);
            toast.success(t('waitlist.added'));
            onClose();
        } catch (error) {
            toast.error(apiErrorMessage(error, t('waitlist.addError')));
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('waitlist.addTitle', {patient: patientName})}</DialogTitle>
                    <DialogDescription>{t('waitlist.addHint')}</DialogDescription>
                </DialogHeader>
                <form
                    id={formId}
                    className={styles.form}
                    onSubmit={(event) => {
                        event.preventDefault();
                        void submit();
                    }}
                >
                    <div className={styles.field}>
                        <Label htmlFor={`${formId}-professional`}>{t('waitlist.professional')}</Label>
                        <NativeSelect
                            id={`${formId}-professional`}
                            value={memberId}
                            onChange={(event) => setMemberId(event.target.value)}
                        >
                            <option value="">{t('waitlist.anyProfessional')}</option>
                            {active.map((member) => (
                                <option key={member.id} value={member.id}>
                                    {member.displayName}
                                </option>
                            ))}
                        </NativeSelect>
                    </div>
                    <fieldset className={styles.field}>
                        <legend>{t('waitlist.weekdays')}</legend>
                        <div className={styles.choices}>
                            {WEEKDAYS.map((day) => (
                                <label key={day} className={styles.choice}>
                                    <input
                                        type="checkbox"
                                        aria-label={weekdayLabel(day, i18n.language)}
                                        checked={weekdays.includes(day)}
                                        onChange={() => setWeekdays((current) => toggle(current, day))}
                                    />
                                    {weekdayLabel(day, i18n.language)}
                                </label>
                            ))}
                        </div>
                    </fieldset>
                    <fieldset className={styles.field}>
                        <legend>{t('waitlist.periods')}</legend>
                        <div className={styles.choices}>
                            {PERIODS.map((period) => (
                                <label key={period} className={styles.choice}>
                                    <input
                                        type="checkbox"
                                        aria-label={t(`waitlist.period.${period}`)}
                                        checked={periods.includes(period)}
                                        onChange={() => setPeriods((current) => toggle(current, period))}
                                    />
                                    {t(`waitlist.period.${period}`)}
                                </label>
                            ))}
                        </div>
                        <p className={styles.hint}>{t('waitlist.emptyMeansAny')}</p>
                    </fieldset>
                    <div className={styles.field}>
                        <Label htmlFor={`${formId}-earliest`}>{t('waitlist.earliestDate')}</Label>
                        <Input
                            id={`${formId}-earliest`}
                            type="date"
                            value={earliestDate}
                            onChange={(event) => setEarliestDate(event.target.value)}
                        />
                    </div>
                    <div className={styles.field}>
                        <Label htmlFor={`${formId}-note`}>{t('waitlist.note')}</Label>
                        <Textarea
                            id={`${formId}-note`}
                            rows={3}
                            maxLength={500}
                            value={note}
                            onChange={(event) => setNote(event.target.value)}
                        />
                    </div>
                </form>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>
                        {t('actions.cancel')}
                    </Button>
                    <Button type="submit" form={formId} disabled={create.isPending}>
                        {t('waitlist.add')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
