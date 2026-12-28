export interface FormField {
  name: string;
  /** Lido por leitores de ecrã e mostrado ao passar o rato */
  label: string;
  page: number;
  /** Em pontos, a partir do canto superior esquerdo */
  x: number;
  y: number;
  width: number;
  height: number;
  multiline?: boolean;
  align?: 'left' | 'right';
}

/** Torna um PDF preenchível. O jsPDF também cria campos, mas sem a letra definida, e nem todos os leitores mostram o que se escreve. */
export async function addFormFields(pdf: ArrayBuffer, fields: FormField[], hidden: Record<string, string> = {}): Promise<Uint8Array<ArrayBuffer>> {
  const { PDFDocument, PDFHexString, PDFName, TextAlignment } = await import('pdf-lib');
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  const form = doc.getForm();
  const pages = doc.getPages();

  for (const { name, label, page, x, y, width, height, multiline, align } of fields) {
    const field = form.createTextField(name);
    if (multiline) field.enableMultiline();
    if (align === 'right') field.setAlignment(TextAlignment.Right);
    field.addToPage(pages[page], { x, y: pages[page].getHeight() - y - height, width, height, borderWidth: 0 });
    field.setFontSize(9);
    field.acroField.dict.set(PDFName.of('TU'), PDFHexString.fromText(label));
  }
  for (const [name, value] of Object.entries(hidden)) {
    const field = form.createTextField(name);
    field.setText(value);
    field.enableReadOnly();
    field.addToPage(pages[0], { x: 0, y: 0, width: 1, height: 1, borderWidth: 0, hidden: true });
  }
  return new Uint8Array(await doc.save());
}

/** O que está escrito nos campos de um PDF; vazio se não tiver campos ou não se conseguir ler. */
export async function readFormFields(pdf: ArrayBuffer): Promise<Record<string, string>> {
  const { PDFDocument, PDFTextField } = await import('pdf-lib');
  try {
    const doc = await PDFDocument.load(pdf, { updateMetadata: false });
    return Object.fromEntries(doc.getForm().getFields()
      .filter(field => field instanceof PDFTextField)
      .map(field => [field.getName(), field.getText()?.trim() ?? '']));
  } catch {
    return {};
  }
}
