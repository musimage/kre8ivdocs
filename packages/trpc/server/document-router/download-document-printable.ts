import { AppError, AppErrorCode } from '@documenso/lib/errors/app-error';
import { getEnvelopeWhereInput } from '@documenso/lib/server-only/envelope/get-envelope-by-id';
import { generatePrintableDraftPdf } from '@documenso/lib/server-only/pdf/generate-printable-draft-pdf';
import { getFileServerSide } from '@documenso/lib/universal/upload/get-file.server';
import { prisma } from '@documenso/prisma';
import { DocumentStatus, EnvelopeType } from '@prisma/client';

import { authenticatedProcedure } from '../trpc';
import {
  ZDownloadDocumentPrintableRequestSchema,
  ZDownloadDocumentPrintableResponseSchema,
} from './download-document-printable.types';

/**
 * KRE8ivU: printable PDF of a draft or sent form, or a reference copy of a
 * completed form. Read-only. Uses the same
 * visibility rules as viewing the document. Nothing is sent or changed.
 */
export const downloadDocumentPrintableRoute = authenticatedProcedure
  .input(ZDownloadDocumentPrintableRequestSchema)
  .output(ZDownloadDocumentPrintableResponseSchema)
  .mutation(async ({ input, ctx }) => {
    const { teamId } = ctx;
    const { envelopeId } = input;

    ctx.logger.info({ input: { envelopeId } });

    const { envelopeWhereInput } = await getEnvelopeWhereInput({
      id: { type: 'envelopeId', id: envelopeId },
      type: EnvelopeType.DOCUMENT,
      userId: ctx.user.id,
      teamId,
    });

    const envelope = await prisma.envelope.findFirst({
      where: envelopeWhereInput,
      include: {
        recipients: { select: { id: true, name: true, signingOrder: true } },
        fields: { include: { signature: true } },
        envelopeItems: {
          include: { documentData: true },
          orderBy: { order: 'asc' },
        },
      },
    });

    if (!envelope) {
      throw new AppError(AppErrorCode.NOT_FOUND, { message: 'Envelope not found' });
    }

    const allowed: DocumentStatus[] = [DocumentStatus.DRAFT, DocumentStatus.PENDING, DocumentStatus.COMPLETED];

    if (!allowed.includes(envelope.status)) {
      throw new AppError(AppErrorCode.INVALID_REQUEST, {
        message: 'This download is only available for draft, sent or completed documents',
      });
    }

    // Completed forms: a reference copy built from the original PDF and saved
    // values. The sealed signed PDF is never read or changed here.
    const isCompleted = envelope.status === DocumentStatus.COMPLETED;

    const items = await Promise.all(
      envelope.envelopeItems.map(async (item) => ({
        pdfData: await getFileServerSide({
          type: item.documentData.type,
          // Completed: start from the original upload, never the sealed PDF.
          data: isCompleted ? item.documentData.initialData : item.documentData.data,
        }),
        fields: envelope.fields.filter((field) => field.envelopeItemId === item.id),
      })),
    );

    const pdf = await generatePrintableDraftPdf({
      items,
      recipients: envelope.recipients,
      footerText: isCompleted ? 'Reference copy, not the signed record. The signed PDF is the legal copy.' : undefined,
    });

    return {
      data: Buffer.from(pdf).toString('base64'),
      envelopeTitle: envelope.title,
    };
  });
