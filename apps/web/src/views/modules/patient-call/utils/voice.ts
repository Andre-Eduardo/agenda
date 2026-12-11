/**
 * Voz na TV de chamada (F07): depois do som, a TV fala o nome e o destino que já mostra.
 * Só usa a Web Speech API do navegador; sem ela, fica em silêncio.
 */

export const DEFAULT_VOICE_TEMPLATE = '{nome}, {destino}';

export type VoiceCall = {patientName: string; destination: string};

/** Troca {nome} e {destino} (ou {name} e {destination}) pelo que a TV mostra. */
export function voiceText(template: string | null | undefined, call: VoiceCall): string {
    const sentence = template?.trim() ? template : DEFAULT_VOICE_TEMPLATE;

    return sentence
        .replaceAll(/\{(nome|name)\}/gi, call.patientName)
        .replaceAll(/\{(destino|destination)\}/gi, call.destination)
        .replaceAll(/\s+/g, ' ')
        .trim();
}

export type SpeechEngine = {
    speak(utterance: SpeechSynthesisUtterance): void;
    cancel(): void;
    getVoices(): SpeechSynthesisVoice[];
};

export type UtteranceFactory = (text: string) => SpeechSynthesisUtterance;

/** Quantas vezes cada chamada é falada (fala e repete uma vez). */
export const VOICE_REPETITIONS = 2;

/** Voz do idioma pedido; se não houver, uma do mesmo idioma-base (pt, en, es). */
export function pickVoice(voices: SpeechSynthesisVoice[], lang: string): SpeechSynthesisVoice | null {
    const wanted = lang.toLowerCase();
    const base = wanted.split('-')[0];

    return (
        voices.find((voice) => voice.lang.toLowerCase() === wanted) ??
        voices.find((voice) => voice.lang.toLowerCase().split(/[-_]/)[0] === base) ??
        null
    );
}

/**
 * Fala cada chamada uma única vez por chave (a chave muda a cada chamada ou rechamada).
 * Re-renderizações com a mesma chave não repetem a fala.
 */
export type BrowserSpeech = {engine: SpeechEngine; makeUtterance: UtteranceFactory};

export function createCallAnnouncer(speech: BrowserSpeech | undefined, lang: string) {
    let lastKey: string | null = null;

    return {
        announce(key: string, text: string): boolean {
            if (speech === undefined || key === lastKey || text.length === 0) return false;

            const {engine, makeUtterance} = speech;

            lastKey = key;
            engine.cancel();
            const voice = pickVoice(engine.getVoices(), lang);

            for (let repetition = 0; repetition < VOICE_REPETITIONS; repetition++) {
                const utterance = makeUtterance(text);

                utterance.lang = voice?.lang ?? lang;
                utterance.voice = voice;
                engine.speak(utterance);
            }

            return true;
        },
        stop(): void {
            speech?.engine.cancel();
        },
    };
}

/** Motor de fala do navegador, ou undefined quando não há (ex.: navegadores antigos de TV). */
export function browserSpeech(): BrowserSpeech | undefined {
    if (
        typeof window === 'undefined' ||
        !('speechSynthesis' in window) ||
        typeof SpeechSynthesisUtterance === 'undefined'
    ) {
        return undefined;
    }

    return {engine: window.speechSynthesis, makeUtterance: (text) => new SpeechSynthesisUtterance(text)};
}
