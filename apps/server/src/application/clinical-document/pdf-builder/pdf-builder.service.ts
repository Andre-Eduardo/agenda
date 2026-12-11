import {Injectable} from '@nestjs/common';
import type {TDocumentDefinitions, Content} from 'pdfmake/interfaces';
import {contentJsonSchema} from '@application/clinical-document/dtos/create-draft.dto';
import type {
    ClinicalDocument,
    PrescriptionContent,
    MedicalCertificateContent,
    ReferralContent,
    ExamRequestContent,
    PhysioCertificateContent,
    PhysioReportContent,
    PsyCertificateContent,
    PsyDeclarationContent,
    PsyReportContent,
} from '@domain/clinical-document/entities';
import {ClinicalDocumentType} from '@domain/clinical-document/entities';
import type {LayoutJson} from '@domain/clinical-document/entities/clinical-document-template.entity';

type ClinicContext = {
    name: string;
    city?: string;
    address?: string;
    phone?: string;
    email?: string;
    logoUrl?: string;
};

type ProfessionalContext = {
    name: string;
    /** Conselho formatado ("CRP 06/123456"); sem ele o documento não é gerado (F21). */
    council: string;
    profession?: string;
    registrationNumber?: string;
    specialty?: string;
};

type PatientContext = {
    name: string;
    documentId?: string;
    birthDate?: string;
};

export type PdfBuildContext = {
    clinic: ClinicContext;
    professional: ProfessionalContext;
    patient: PatientContext;
    document: ClinicalDocument;
    layoutJson: LayoutJson;
};

/** "2026-12-05" → "05/12/2026", sem passar por fuso horário. */
function formatIsoDate(value: string): string {
    const [year, month, day] = value.split('-');

    return `${day}/${month}/${year}`;
}

@Injectable()
export class PdfBuilderService {
    generateBuffer(ctx: PdfBuildContext): Promise<Buffer> {
        const docDefinition = this.buildDocDefinition(ctx);
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- pdfmake does not support ESM
        const pdfmake = require('pdfmake/build/pdfmake') as typeof import('pdfmake');
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- pdfmake font loaded via CommonJS
        const HelveticaFont = require('pdfmake/build/standard-fonts/Helvetica');

        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- pdfmake font container loaded via CommonJS require
        pdfmake.addFontContainer(HelveticaFont);
        const pdf = pdfmake.createPdf(docDefinition);

        return pdf.getBuffer();
    }

    private buildDocDefinition(ctx: PdfBuildContext): TDocumentDefinitions {
        const {clinic, professional, patient, document, layoutJson} = ctx;

        const layoutOverrides = layoutJson as Partial<TDocumentDefinitions>;
        const margins: [number, number, number, number] = [40, 60, 40, 60];

        const header: Content = {
            stack: [
                {
                    columns: [
                        {
                            stack: [
                                {text: clinic.name, style: 'clinicName'},
                                clinic.address ? {text: clinic.address, style: 'clinicDetail'} : '',
                                clinic.phone ? {text: `Tel: ${clinic.phone}`, style: 'clinicDetail'} : '',
                                clinic.email ? {text: clinic.email, style: 'clinicDetail'} : '',
                            ],
                        },
                    ],
                },
                {
                    canvas: [{type: 'line', x1: 0, y1: 5, x2: 515, y2: 5, lineWidth: 1, lineColor: '#cccccc'}],
                },
            ],
            margin: [40, 20, 40, 10],
        };

        const footer = (currentPage: number, pageCount: number): Content => ({
            stack: [
                {
                    canvas: [{type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 0.5, lineColor: '#cccccc'}],
                },
                {
                    columns: [
                        {
                            stack: [
                                {text: professional.name, style: 'footerProfessional'},
                                {text: professional.council, style: 'footerDetail'},
                                professional.specialty ? {text: professional.specialty, style: 'footerDetail'} : '',
                            ],
                        },
                        {
                            text: `Página ${currentPage} de ${pageCount}`,
                            style: 'footerPage',
                            alignment: 'right',
                        },
                    ],
                },
            ],
            margin: [40, 5, 40, 10],
        });

        const patientSection: Content = {
            table: {
                widths: ['*'],
                body: [
                    [
                        {
                            stack: [
                                {text: 'Paciente', style: 'sectionLabel'},
                                {text: patient.name, style: 'patientName'},
                                patient.documentId ? {text: `CPF: ${patient.documentId}`, style: 'patientDetail'} : '',
                                patient.birthDate
                                    ? {text: `Data de Nascimento: ${patient.birthDate}`, style: 'patientDetail'}
                                    : '',
                            ],
                            fillColor: '#f8f8f8',
                            margin: [8, 8, 8, 8],
                        },
                    ],
                ],
            },
            layout: 'noBorders',
            margin: [0, 0, 0, 16],
        };

        const documentTitle = this.getDocumentTitle(document.type);
        // Local e data por extenso, como pedem os documentos do CFP.
        const longDate = new Date().toLocaleDateString('pt-BR', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            timeZone: 'America/Sao_Paulo',
        });
        const documentDate = clinic.city ? `${clinic.city}, ${longDate}` : longDate;

        const titleSection: Content = {
            stack: [
                {text: documentTitle, style: 'documentTitle'},
                {text: documentDate, style: 'documentDate'},
            ],
            margin: [0, 0, 0, 20],
        };

        const contentSection = this.buildContentSection(document);

        const signatureSection: Content = {
            stack: [
                {
                    canvas: [
                        {
                            type: 'line',
                            x1: 100,
                            y1: 40,
                            x2: 400,
                            y2: 40,
                            lineWidth: 0.5,
                            lineColor: '#333333',
                        },
                    ],
                },
                {text: professional.name, style: 'signatureName', alignment: 'center'},
                professional.profession
                    ? {text: professional.profession, style: 'signatureDetail', alignment: 'center'}
                    : '',
                {text: professional.council, style: 'signatureDetail', alignment: 'center'},
            ],
            margin: [0, 40, 0, 0],
        };

        return {
            ...layoutOverrides,
            pageSize: 'A4',
            pageMargins: margins,
            header,
            footer,
            content: [titleSection, patientSection, contentSection, signatureSection],
            styles: {
                clinicName: {fontSize: 14, bold: true, color: '#1a1a2e'},
                clinicDetail: {fontSize: 9, color: '#666666'},
                documentTitle: {fontSize: 16, bold: true, alignment: 'center', color: '#1a1a2e'},
                documentDate: {fontSize: 10, alignment: 'center', color: '#666666', margin: [0, 4, 0, 0]},
                sectionLabel: {fontSize: 8, bold: true, color: '#888888', margin: [0, 0, 0, 2]},
                patientName: {fontSize: 12, bold: true, color: '#1a1a2e'},
                patientDetail: {fontSize: 10, color: '#444444'},
                medicationName: {fontSize: 11, bold: true, color: '#1a1a2e'},
                medicationDetail: {fontSize: 10, color: '#444444'},
                sectionHeader: {fontSize: 11, bold: true, color: '#1a1a2e', margin: [0, 8, 0, 4]},
                bodyText: {fontSize: 10, color: '#333333', lineHeight: 1.5},
                footerProfessional: {fontSize: 9, bold: true, color: '#333333'},
                footerDetail: {fontSize: 8, color: '#666666'},
                footerPage: {fontSize: 8, color: '#888888'},
                signatureName: {fontSize: 10, bold: true, color: '#1a1a2e'},
                signatureDetail: {fontSize: 9, color: '#666666'},
                observations: {fontSize: 10, color: '#555555', italics: true, margin: [0, 8, 0, 0]},
                ...layoutOverrides.styles,
            },
            defaultStyle: {
                font: 'Helvetica',
                fontSize: 10,
                ...layoutOverrides.defaultStyle,
            },
        };
    }

    private getDocumentTitle(type: ClinicalDocumentType): string {
        const titles: Record<ClinicalDocumentType, string> = {
            [ClinicalDocumentType.PRESCRIPTION]: 'RECEITUÁRIO MÉDICO',
            [ClinicalDocumentType.PRESCRIPTION_SPECIAL]: 'RECEITUÁRIO ESPECIAL (CONTROLADO)',
            [ClinicalDocumentType.MEDICAL_CERTIFICATE]: 'ATESTADO MÉDICO',
            [ClinicalDocumentType.REFERRAL]: 'ENCAMINHAMENTO',
            [ClinicalDocumentType.EXAM_REQUEST]: 'SOLICITAÇÃO DE EXAMES',
            [ClinicalDocumentType.PSY_DECLARATION]: 'DECLARAÇÃO',
            [ClinicalDocumentType.PSY_CERTIFICATE]: 'ATESTADO PSICOLÓGICO',
            [ClinicalDocumentType.PSY_REPORT]: 'RELATÓRIO PSICOLÓGICO',
            [ClinicalDocumentType.PSY_EXPERT_REPORT]: 'LAUDO PSICOLÓGICO',
            [ClinicalDocumentType.PSY_OPINION]: 'PARECER PSICOLÓGICO',
            [ClinicalDocumentType.PHYSIO_REPORT]: 'RELATÓRIO FISIOTERAPÊUTICO',
            [ClinicalDocumentType.PHYSIO_CERTIFICATE]: 'DECLARAÇÃO DE COMPARECIMENTO',
        };

        return titles[type];
    }

    private buildContentSection(document: ClinicalDocument): Content {
        const content = contentJsonSchema.parse({...document.contentJson, __type: document.type});

        switch (content.__type) {
            case 'PRESCRIPTION':
            case 'PRESCRIPTION_SPECIAL': {
                return this.buildPrescriptionContent(content);
            }
            case 'MEDICAL_CERTIFICATE': {
                return this.buildCertificateContent(content);
            }
            case 'REFERRAL': {
                return this.buildReferralContent(content);
            }
            case 'EXAM_REQUEST': {
                return this.buildExamRequestContent(content);
            }
            case 'PSY_DECLARATION': {
                return this.buildPsyDeclarationContent(content);
            }
            case 'PSY_CERTIFICATE': {
                return this.buildPsyCertificateContent(content);
            }
            case 'PSY_REPORT':
            case 'PSY_EXPERT_REPORT':
            case 'PSY_OPINION': {
                return this.buildPsyReportContent(content);
            }
            case 'PHYSIO_REPORT': {
                return this.buildPhysioReportContent(content);
            }
            case 'PHYSIO_CERTIFICATE': {
                return this.buildPhysioCertificateContent(content);
            }

            default: {
                const unknownType: never = content;

                throw new Error(`Unsupported document type: ${JSON.stringify(unknownType)}`);
            }
        }
    }

    /** Seção numerada dos documentos do CFP ("1. Identificação"). */
    private section(title: string, text: string): Content[] {
        return [
            {text: title, style: 'sectionHeader'},
            {text, style: 'bodyText'},
        ];
    }

    private psyIdentification(content: {requester: string; purpose: string}): Content[] {
        return [
            {text: `Solicitante: ${content.requester}`, style: 'bodyText'},
            {text: `Finalidade: ${content.purpose}`, style: 'bodyText'},
        ];
    }

    private buildPsyDeclarationContent(content: PsyDeclarationContent): Content {
        return {
            stack: [
                ...this.psyIdentification(content),
                {
                    text: `Declaro, para os devidos fins, que ${content.attendance}`,
                    style: 'bodyText',
                    margin: [0, 12, 0, 0],
                },
            ],
        };
    }

    private buildPsyCertificateContent(content: PsyCertificateContent): Content {
        const leave =
            content.daysOff && content.startDate
                ? ` Recomenda-se afastamento de ${content.daysOff} dia(s), a partir de ${formatIsoDate(content.startDate)}.`
                : '';

        return {
            stack: [
                ...this.psyIdentification(content),
                {
                    text: `Atesto, para os devidos fins, que ${content.condition}.${leave}`,
                    style: 'bodyText',
                    margin: [0, 12, 0, 0],
                },
                content.cid ? {text: `CID: ${content.cid}`, style: 'bodyText', margin: [0, 8, 0, 0]} : '',
            ],
        };
    }

    /** Relatório, laudo e parecer: itens da Resolução CFP nº 06/2019, numerados na ordem dela. */
    private buildPsyReportContent(content: PsyReportContent): Content {
        const sections: Array<[string, string | undefined]> = [
            ['Descrição da demanda', content.demand],
            ['Procedimento', content.procedure],
            ['Análise', content.analysis],
            ['Conclusão', content.conclusion],
            ['Referências', content.references],
        ];
        const filled = sections.filter((entry): entry is [string, string] => Boolean(entry[1]));

        return {
            stack: [
                {text: '1. Identificação', style: 'sectionHeader'},
                ...this.psyIdentification(content),
                ...filled.flatMap(([title, text], index) => this.section(`${index + 2}. ${title}`, text)),
            ],
        };
    }

    private buildPhysioReportContent(content: PhysioReportContent): Content {
        const period = `${formatIsoDate(content.periodStart)} a ${formatIsoDate(content.periodEnd)}`;
        const sessions = content.sessions ? `, ${content.sessions} sessões` : '';

        return {
            stack: [
                {text: `Finalidade: ${content.purpose}`, style: 'bodyText'},
                {text: `Período de atendimento: ${period}${sessions}`, style: 'bodyText'},
                ...this.section('Diagnóstico cinético-funcional', content.diagnosis),
                ...this.section('Tratamento realizado', content.treatment),
                ...this.section('Evolução', content.evolution),
                ...this.section('Conclusão e orientações', content.conclusion),
            ],
        };
    }

    private buildPhysioCertificateContent(content: PhysioCertificateContent): Content {
        return {
            stack: [
                {text: `Finalidade: ${content.purpose}`, style: 'bodyText'},
                {
                    text: `Declaro, para os devidos fins, que ${content.attendance}`,
                    style: 'bodyText',
                    margin: [0, 12, 0, 0],
                },
            ],
        };
    }

    private buildPrescriptionContent(content: PrescriptionContent): Content {
        const medItemMargin: [number, number, number, number] = [0, 0, 0, 8];
        const medicationRows = content.medications.map((med, idx) => ({
            stack: [
                {
                    columns: [
                        {text: `${idx + 1}.`, width: 20, style: 'medicationName'},
                        {text: med.name, style: 'medicationName'},
                    ],
                },
                {
                    text: `${med.dosage} — ${med.frequency} por ${med.duration}`,
                    style: 'medicationDetail',
                    margin: [20, 0, 0, 0] as [number, number, number, number],
                },
                med.instructions
                    ? {
                          text: `Instruções: ${med.instructions}`,
                          style: 'medicationDetail',
                          margin: [20, 0, 0, 4] as [number, number, number, number],
                      }
                    : {text: '', margin: [0, 0, 0, 4] as [number, number, number, number]},
            ],
            margin: medItemMargin,
        }));

        return {
            stack: [
                {text: 'Medicamentos', style: 'sectionHeader'},
                ...medicationRows,
                content.observations ? {text: `Observações: ${content.observations}`, style: 'observations'} : '',
            ],
        };
    }

    private buildCertificateContent(content: MedicalCertificateContent): Content {
        const startDate = formatIsoDate(content.startDate);

        return {
            stack: [
                {
                    text: `Atesto para os devidos fins que o(a) paciente encontra-se ${content.reason}, necessitando de afastamento de suas atividades pelo período de ${content.daysOff} dia(s), a partir de ${startDate}.`,
                    style: 'bodyText',
                },
                content.cid ? {text: `CID-10: ${content.cid}`, style: 'bodyText', margin: [0, 8, 0, 0]} : '',
                content.observations ? {text: `Observações: ${content.observations}`, style: 'observations'} : '',
            ],
        };
    }

    private buildReferralContent(content: ReferralContent): Content {
        const urgencyLabel: Record<string, string> = {
            ROUTINE: 'Rotina',
            PRIORITY: 'Prioritário',
            URGENT: 'Urgente',
        };

        return {
            stack: [
                {text: 'Encaminho para avaliação e conduta:', style: 'sectionHeader'},
                {
                    table: {
                        widths: ['30%', '70%'],
                        body: [
                            [
                                {text: 'Especialidade:', bold: true, style: 'bodyText'},
                                {text: content.specialty, style: 'bodyText'},
                            ],
                            [
                                {text: 'Motivo:', bold: true, style: 'bodyText'},
                                {text: content.reason, style: 'bodyText'},
                            ],
                            [
                                {text: 'Prioridade:', bold: true, style: 'bodyText'},
                                {text: urgencyLabel[content.urgency] ?? content.urgency, style: 'bodyText'},
                            ],
                        ],
                    },
                    layout: 'lightHorizontalLines',
                    margin: [0, 0, 0, 8],
                },
                content.observations ? {text: `Observações: ${content.observations}`, style: 'observations'} : '',
            ],
        };
    }

    private buildExamRequestContent(content: ExamRequestContent): Content {
        const examItemMargin: [number, number, number, number] = [0, 0, 0, 6];
        const examRows = content.exams.map((exam, idx) => ({
            stack: [
                {
                    columns: [
                        {text: `${idx + 1}.`, width: 20, style: 'medicationName'},
                        {
                            stack: [
                                {
                                    text: exam.code ? `${exam.name} (${exam.code})` : exam.name,
                                    style: 'medicationName',
                                },
                                exam.justification
                                    ? {text: `Justificativa: ${exam.justification}`, style: 'medicationDetail'}
                                    : '',
                            ],
                        },
                    ],
                },
            ],
            margin: examItemMargin,
        }));

        return {
            stack: [
                {text: 'Exames Solicitados', style: 'sectionHeader'},
                ...examRows,
                content.priority
                    ? {text: `Prioridade: ${content.priority}`, style: 'bodyText', margin: [0, 8, 0, 0]}
                    : '',
                content.observations ? {text: `Observações: ${content.observations}`, style: 'observations'} : '',
            ],
        };
    }
}
