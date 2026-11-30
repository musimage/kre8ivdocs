import { downloadFile } from '@documenso/lib/client-only/download-file';
import { base64 } from '@documenso/lib/universal/base64';
import { trpc } from '@documenso/trpc/react';
import { cn } from '@documenso/ui/lib/utils';
import { Button } from '@documenso/ui/primitives/button';
import { useToast } from '@documenso/ui/primitives/use-toast';
import { PrinterIcon } from 'lucide-react';

export type DocumentPrintDownloadButtonProps = {
  className?: string;
  envelopeId: string;
  label?: string;
  fileSuffix?: string;
  size?: 'default' | 'sm';
};

/**
 * KRE8ivU: download a form with its typed values filled in. Drafts and sent
 * forms print for paper signing (unsigned spots blank). Completed forms give a
 * reference copy; the sealed signed PDF is never changed. Nothing is sent.
 */
export const DocumentPrintDownloadButton = ({
  className,
  envelopeId,
  label = 'Download to print',
  fileSuffix = 'print',
  size = 'default',
}: DocumentPrintDownloadButtonProps) => {
  const { toast } = useToast();

  const { mutateAsync: downloadPrintable, isPending } = trpc.document.downloadPrintable.useMutation();

  const onClick = async () => {
    try {
      // Let any field still being typed save first.
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
        await new Promise((resolve) => setTimeout(resolve, 600));
      }

      const { data, envelopeTitle } = await downloadPrintable({ envelopeId });

      const buffer = new Uint8Array(base64.decode(data));
      const blob = new Blob([buffer], { type: 'application/pdf' });

      downloadFile({
        data: blob,
        filename: `${envelopeTitle} - ${fileSuffix}.pdf`,
      });
    } catch (error) {
      console.error(error);

      toast({
        title: 'Could not make the filled copy',
        description: 'Please try again. If it keeps failing, tell Douglas.',
        variant: 'destructive',
      });
    }
  };

  return (
    <Button
      type="button"
      className={cn('w-full', className)}
      variant="outline"
      size={size}
      loading={isPending}
      onClick={() => void onClick()}
      data-testid="document-print-download-button"
    >
      {!isPending && <PrinterIcon className="mr-2 h-4 w-4" />}
      {label}
    </Button>
  );
};
