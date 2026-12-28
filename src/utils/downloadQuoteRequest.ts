import type { QuoteContent } from '../types/quoteRequest';
import { t } from '../i18n';
import { loadDocumentFonts, measureText } from './documentFonts';
import { renderPDF } from './exportPDF';
import { addFormFields } from './formFields';
import { fileSlug } from './projectName';
import { buildRequestDocument } from './requestDocument';
import { REQUEST_VERSION_FIELD } from './filledRequest';

export async function downloadQuoteRequest(request: { version: number; createdAt: string; content: QuoteContent }) {
  const fonts = await loadDocumentFonts();
  const { doc, fields } = renderPDF(buildRequestDocument(request, new Date(), measureText), fonts);
  const pdf = await addFormFields(doc.output('arraybuffer'), fields, { [REQUEST_VERSION_FIELD]: String(request.version) });

  const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${t('pedido_orcamento')}_${fileSlug(request.content.title)}_v${request.version}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
