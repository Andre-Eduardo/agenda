import {useSearchFormTemplates, useStart, type FormTemplate} from '@agenda-app/client';
import type {UseQueryResult} from '@tanstack/react-query';
import {useNavigate} from '@tanstack/react-router';
import {ClipboardList} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/componentes/button';
import {Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle} from '@/components/ui/componentes/dialog';
import {Skeleton} from '@/components/ui/componentes/skeleton';
import {useProfessionProfile} from '@/hooks/useProfessionProfile';
import {css} from '@/styled-system/css';

const groupTitle = css({fontSize: 'xs', color: 'text.secondary', mt: '3', mb: '1.5'});
const list = css({display: 'flex', flexDirection: 'column', gap: '1.5', maxH: '[60vh]', overflowY: 'auto'});
const item = css({
    display: 'flex',
    alignItems: 'flex-start',
    gap: '3',
    textAlign: 'left',
    p: '3',
    borderWidth: '1px',
    borderColor: 'border',
    rounded: 'md',
    bg: 'bg.card',
    cursor: 'pointer',
    _hover: {borderColor: 'primary.border', bg: 'primary.surface'},
    _disabled: {opacity: '0.6', cursor: 'wait'},
});
const itemName = css({fontSize: 'sm', fontWeight: 'medium', color: 'text.primary'});
const itemDescription = css({fontSize: 'xs', color: 'text.secondary'});
const icon = css({w: '4', h: '4', mt: '0.5', color: 'primary', flexShrink: '0'});

interface PaginatedTemplates {
    data: FormTemplate[];
    totalCount: number;
}

export function ApplyFormDialog({patientId, onClose}: {patientId: string; onClose: () => void}) {
    const navigate = useNavigate();
    const {profile} = useProfessionProfile();
    const templatesQuery = useSearchFormTemplates({limit: 100}) as unknown as UseQueryResult<PaginatedTemplates>;
    const start = useStart();

    const templates = templatesQuery.data?.data ?? [];
    const suggestedCodes = profile?.suggestedForms ?? [];
    const suggested = templates.filter((t) => suggestedCodes.includes(t.code));
    const others = templates.filter((t) => !suggested.includes(t));

    function apply(template: FormTemplate) {
        start.mutate(
            {patientId, data: {templateId: template.id}},
            {
                onSuccess: (form) => {
                    onClose();
                    void navigate({
                        to: '/patients/$patientId/forms/$formId',
                        params: {patientId, formId: form.id},
                    });
                },
                onError: () => toast.error('Não foi possível aplicar o formulário.'),
            }
        );
    }

    function renderItem(template: FormTemplate) {
        return (
            <button
                key={template.id}
                type="button"
                className={item}
                disabled={start.isPending}
                onClick={() => apply(template)}
            >
                <ClipboardList className={icon} />
                <span>
                    <span className={itemName}>{template.name}</span>
                    {typeof template.description === 'string' && (
                        <span className={itemDescription}> · {template.description}</span>
                    )}
                </span>
            </button>
        );
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Aplicar formulário</DialogTitle>
                    <DialogDescription>Escolha o formulário ou a escala para preencher agora.</DialogDescription>
                </DialogHeader>
                {templatesQuery.isLoading ? (
                    <div className={list}>
                        {[0, 1, 2].map((i) => (
                            <Skeleton key={i} className={css({h: '12'})} />
                        ))}
                    </div>
                ) : (
                    <div className={list}>
                        {suggested.length > 0 && (
                            <>
                                <div className={groupTitle}>Sugeridos para {profile?.label ?? 'sua profissão'}</div>
                                {suggested.map(renderItem)}
                            </>
                        )}
                        {others.length > 0 && (
                            <>
                                <div className={groupTitle}>{suggested.length > 0 ? 'Outros' : 'Formulários'}</div>
                                {others.map(renderItem)}
                            </>
                        )}
                        {templates.length === 0 && <p className={itemDescription}>Nenhum formulário disponível.</p>}
                    </div>
                )}
                <Button variant="outline" onClick={onClose}>
                    Cancelar
                </Button>
            </DialogContent>
        </Dialog>
    );
}
