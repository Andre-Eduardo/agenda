-- F21: documentos do CFP (Resolução nº 06/2019) e da fisioterapia
ALTER TYPE "clinical_document_type" ADD VALUE IF NOT EXISTS 'PSY_DECLARATION';
ALTER TYPE "clinical_document_type" ADD VALUE IF NOT EXISTS 'PSY_CERTIFICATE';
ALTER TYPE "clinical_document_type" ADD VALUE IF NOT EXISTS 'PSY_REPORT';
ALTER TYPE "clinical_document_type" ADD VALUE IF NOT EXISTS 'PSY_EXPERT_REPORT';
ALTER TYPE "clinical_document_type" ADD VALUE IF NOT EXISTS 'PSY_OPINION';
ALTER TYPE "clinical_document_type" ADD VALUE IF NOT EXISTS 'PHYSIO_REPORT';
ALTER TYPE "clinical_document_type" ADD VALUE IF NOT EXISTS 'PHYSIO_CERTIFICATE';
