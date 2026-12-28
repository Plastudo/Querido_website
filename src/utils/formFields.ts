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
export async function addFormFields(pdf: ArrayBuffer, fields: FormField[]): Promise<Uint8Array<ArrayBuffer>> {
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
  return new Uint8Array(await doc.save());
}
