import {describe, expect, it, vi} from 'vitest';
import {createCallAnnouncer, pickVoice, voiceText} from './voice';

function voice(lang: string): SpeechSynthesisVoice {
    return {lang, name: lang, default: false, localService: true, voiceURI: lang};
}

function fakeEngine(voices: SpeechSynthesisVoice[] = []) {
    return {speak: vi.fn(), cancel: vi.fn(), getVoices: () => voices};
}

const makeUtterance = (text: string) => ({text}) as unknown as SpeechSynthesisUtterance;

describe('voiceText', () => {
    it('uses the default sentence with what the TV shows', () => {
        expect(voiceText(null, {patientName: 'Maria S.', destination: 'Sala 2'})).toBe('Maria S., Sala 2');
        expect(voiceText('   ', {patientName: 'Maria S.', destination: 'Sala 2'})).toBe('Maria S., Sala 2');
    });

    it('fills a custom sentence', () => {
        expect(
            voiceText('{nome}, dirija-se à {destino}. {NOME}', {patientName: 'João P.', destination: 'Guichê 5'})
        ).toBe('João P., dirija-se à Guichê 5. João P.');
    });
});

describe('pickVoice', () => {
    it('prefers the exact language, then the same base language', () => {
        expect(pickVoice([voice('en-US'), voice('pt-PT'), voice('pt-BR')], 'pt-BR')?.lang).toBe('pt-BR');
        expect(pickVoice([voice('en-US'), voice('pt_PT')], 'pt-BR')?.lang).toBe('pt_PT');
        expect(pickVoice([voice('en-US')], 'pt-BR')).toBeNull();
    });
});

describe('createCallAnnouncer', () => {
    it('speaks each call once, repeating the sentence one time', () => {
        const engine = fakeEngine([voice('pt-BR')]);
        const announcer = createCallAnnouncer({engine, makeUtterance}, 'pt-BR');

        expect(announcer.announce('call-1', 'Maria S., Sala 2')).toBe(true);
        expect(engine.cancel).toHaveBeenCalledTimes(1);
        expect(engine.speak).toHaveBeenCalledTimes(2);
        expect(engine.speak.mock.calls[0][0]).toMatchObject({text: 'Maria S., Sala 2', lang: 'pt-BR'});
    });

    it('does not speak again for the same call on re-render', () => {
        const engine = fakeEngine();
        const announcer = createCallAnnouncer({engine, makeUtterance}, 'pt-BR');

        announcer.announce('call-1', 'Maria');
        announcer.announce('call-1', 'Maria');
        expect(engine.speak).toHaveBeenCalledTimes(2);

        announcer.announce('call-2', 'Maria');
        expect(engine.speak).toHaveBeenCalledTimes(4);
    });

    it('stays silent without speech support', () => {
        expect(createCallAnnouncer(undefined, 'pt-BR').announce('call-1', 'Maria')).toBe(false);
    });
});
