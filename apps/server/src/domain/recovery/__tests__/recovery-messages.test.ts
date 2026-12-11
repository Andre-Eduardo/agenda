import {RecoveryQueue} from '@domain/recovery/entities';
import {recoveryMessage} from '@domain/recovery/recovery-messages';

describe('recoveryMessage', () => {
    const at = new Date('2030-03-14T17:30:00.000Z');

    it('greets the patient by first name', () => {
        expect(recoveryMessage(RecoveryQueue.NO_SHOW, 'Ana Maria Souza', at)).toMatch(/^Olá, Ana!/);
        expect(recoveryMessage(RecoveryQueue.OVERDUE_RETURN, 'Bruno', at)).toContain('retorno');
    });

    it('tells the local date and time of the visit to confirm', () => {
        expect(recoveryMessage(RecoveryQueue.UNCONFIRMED, 'Carla', at, 'America/Sao_Paulo')).toContain(
            'dia 14/03 às 14:30'
        );
    });
});
