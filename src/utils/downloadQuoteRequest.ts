import type { QuoteContent } from '../types/quoteRequest';
import { t } from '../i18n';
import { loadDocumentFonts, measureText } from './documentFonts';
import { exportPDF } from './exportPDF';
import { fileSlug } from './projectName';
import { buildRequestDocument } from './requestDocument';

export async function downloadQuoteRequest(request: { version: number; createdAt: string; content: QuoteContent }) {
  const fonts = await loadDocumentFonts();
  const name = `${t('pedido_orcamento')}_${fileSlug(request.content.title)}_v${request.version}.pdf`;
  exportPDF(buildRequestDocument(request, new Date(), measureText), fonts, name);
}
