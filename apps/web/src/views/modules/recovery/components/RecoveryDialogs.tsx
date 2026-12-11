import {useId, useState} from 'react';
import {
    RecoveryActionStatus,
    RecoveryChannel,
    type RecoveryItem,
    SendRecoveryMessageDtoChannel,
    useRecordRecoveryAction,
    useSendRecoveryMessage,
} from '@agenda-app/client';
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
import {Label} from '@/components/ui/componentes/label';
import {Textarea} from '@/components/ui/componentes/textarea';
import {apiErrorMessage} from '../utils';
import styles from './styles.module.css';

const SEND_CHANNELS = Object.values(SendRecoveryMessageDtoChannel);
const CONTACT_CHANNELS = Object.values(RecoveryChannel);
const STATUSES = Object.values(RecoveryActionStatus);

function isOneOf<T extends string>(options: readonly T[], value: string): value is T {
    return options.some((option) => option === value);
}

/** Envia a mensagem pronta (editável) da fila pelo canal escolhido; o envio conta como contato. */
export function SendMessageDialog({
    item,
    onClose,
    onDone,
}: {
    item: RecoveryItem;
    onClose: () => void;
    onDone: () => void;
}) {
    const {t} = useTranslation();
    const formId = useId();
    const send = useSendRecoveryMessage();
    const [channel, setChannel] = useState<SendRecoveryMessageDtoChannel>(
        item.patientPhone ? SendRecoveryMessageDtoChannel.WHATSAPP : SendRecoveryMessageDtoChannel.EMAIL
    );
    const [message, setMessage] = useState(item.suggestedMessage);

    const submit = async () => {
        try {
            await send.mutateAsync({
                patientId: item.patientId,
                data: {queue: item.queue, appointmentId: item.appointmentId, channel, message: message.trim() || null},
            });
            toast.success(t('recovery.messageSent'));
            onDone();
        } catch (error) {
            toast.error(apiErrorMessage(error, t('recovery.messageError')));
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('recovery.sendMessageTo', {patient: item.patientName})}</DialogTitle>
                    <DialogDescription>{t('recovery.sendMessageHint')}</DialogDescription>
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
                        <Label htmlFor={`${formId}-channel`}>{t('recovery.channel')}</Label>
                        <select
                            id={`${formId}-channel`}
                            className={styles.select}
                            value={channel}
                            onChange={(event) => {
                                if (isOneOf(SEND_CHANNELS, event.target.value)) setChannel(event.target.value);
                            }}
                        >
                            {SEND_CHANNELS.map((option) => (
                                <option key={option} value={option}>
                                    {t(`recovery.channels.${option}`)}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className={styles.field}>
                        <Label htmlFor={`${formId}-message`}>{t('recovery.message')}</Label>
                        <Textarea
                            id={`${formId}-message`}
                            rows={5}
                            maxLength={1000}
                            value={message}
                            onChange={(event) => setMessage(event.target.value)}
                        />
                    </div>
                </form>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>
                        {t('actions.cancel')}
                    </Button>
                    <Button type="submit" form={formId} disabled={send.isPending}>
                        {t('recovery.send')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/** Registra um contato feito fora do sistema (ligação, conversa no balcão, etc.). */
export function RecordContactDialog({
    item,
    onClose,
    onDone,
}: {
    item: RecoveryItem;
    onClose: () => void;
    onDone: () => void;
}) {
    const {t} = useTranslation();
    const formId = useId();
    const record = useRecordRecoveryAction();
    const [status, setStatus] = useState<RecoveryActionStatus>(RecoveryActionStatus.NO_ANSWER);
    const [channel, setChannel] = useState<RecoveryChannel>(RecoveryChannel.PHONE);
    const [note, setNote] = useState('');

    const submit = async () => {
        try {
            await record.mutateAsync({
                data: {
                    patientId: item.patientId,
                    appointmentId: item.appointmentId,
                    queue: item.queue,
                    status,
                    channel,
                    note: note.trim() || null,
                },
            });
            toast.success(t('recovery.contactSaved'));
            onDone();
        } catch (error) {
            toast.error(apiErrorMessage(error, t('recovery.contactError')));
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('recovery.recordContactFor', {patient: item.patientName})}</DialogTitle>
                    <DialogDescription>{t('recovery.recordContactHint')}</DialogDescription>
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
                        <Label htmlFor={`${formId}-status`}>{t('recovery.outcome')}</Label>
                        <select
                            id={`${formId}-status`}
                            className={styles.select}
                            value={status}
                            onChange={(event) => {
                                if (isOneOf(STATUSES, event.target.value)) setStatus(event.target.value);
                            }}
                        >
                            {STATUSES.map((option) => (
                                <option key={option} value={option}>
                                    {t(`recovery.statuses.${option}`)}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className={styles.field}>
                        <Label htmlFor={`${formId}-channel`}>{t('recovery.channel')}</Label>
                        <select
                            id={`${formId}-channel`}
                            className={styles.select}
                            value={channel}
                            onChange={(event) => {
                                if (isOneOf(CONTACT_CHANNELS, event.target.value)) setChannel(event.target.value);
                            }}
                        >
                            {CONTACT_CHANNELS.map((option) => (
                                <option key={option} value={option}>
                                    {t(`recovery.channels.${option}`)}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className={styles.field}>
                        <Label htmlFor={`${formId}-note`}>{t('recovery.note')}</Label>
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
                    <Button type="submit" form={formId} disabled={record.isPending}>
                        {t('actions.save')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
