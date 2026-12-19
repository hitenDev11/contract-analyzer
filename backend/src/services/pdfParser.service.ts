import { PDFParse } from 'pdf-parse';

export const extractTextFromPDF = async (
  buffer: Buffer
): Promise<string> => {
  try {
    const parser = new PDFParse({ data: buffer });

    const result = await parser.getText();
    const text = result.text.trim();

    if (!text) {
      throw new Error('The PDF contains no extractable text');
    }

    return text;
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Unknown error';

    throw new Error(`PDF text extraction failed: ${message}`);
  }
};

/**
 * Splits normalized PDF text into overlapping chunks without breaking words.
 * Targets `chunkSize` (default 800 chars) and `overlap` (default 100 chars)
 * while snapping boundaries to whitespace so clauses are never cut mid-word.
 */
export const splitIntoChunks = (
  text: string,
  chunkSize: number = 800,
  overlap: number = 100
): string[] => {
  if (chunkSize <= 0 || !Number.isInteger(chunkSize)) {
    throw new Error('chunkSize must be a positive integer');
  }

  if (
    overlap < 0 ||
    !Number.isInteger(overlap) ||
    overlap >= chunkSize
  ) {
    throw new Error(
      'overlap must be a non-negative integer smaller than chunkSize'
    );
  }

  const cleanedText = text.replace(/\s+/g, ' ').trim();
  if (!cleanedText) {
    return [];
  }

  const chunks: string[] = [];
  let startIndex = 0;

  while (startIndex < cleanedText.length) {
    const rawEnd = Math.min(startIndex + chunkSize, cleanedText.length);
    let endIndex = rawEnd;

    // Snap chunk end backward to a word boundary unless already at whitespace or end of text
    if (
      endIndex < cleanedText.length &&
      cleanedText[endIndex] !== ' ' &&
      cleanedText[endIndex - 1] !== ' '
    ) {
      const lastSpace = cleanedText.lastIndexOf(' ', endIndex - 1);
      if (lastSpace > startIndex) {
        endIndex = lastSpace;
      }
    }

    const chunk = cleanedText.substring(startIndex, endIndex).trim();
    if (chunk.length > 0) {
      chunks.push(chunk);
    }

    // Stop cleanly once the end of the document has been included
    if (endIndex >= cleanedText.length) {
      break;
    }

    if (overlap === 0) {
      let nextStart = endIndex;
      while (nextStart < cleanedText.length && cleanedText[nextStart] === ' ') {
        nextStart++;
      }
      startIndex = nextStart;
      continue;
    }

    // Choose next start near (endIndex - overlap), snapped to a complete word boundary
    const targetStart = Math.max(startIndex + 1, endIndex - overlap);
    let nextStart = targetStart;

    if (
      nextStart < cleanedText.length &&
      cleanedText[nextStart - 1] !== ' ' &&
      cleanedText[nextStart] !== ' '
    ) {
      // Prefer walking slightly backward to keep at least `overlap` chars when a word boundary exists
      const prevSpace = cleanedText.lastIndexOf(' ', nextStart - 1);
      if (prevSpace >= startIndex) {
        nextStart = prevSpace + 1;
      } else {
        const nextSpace = cleanedText.indexOf(' ', nextStart);
        if (nextSpace !== -1 && nextSpace + 1 < endIndex) {
          nextStart = nextSpace + 1;
        }
      }
    }

    while (nextStart < cleanedText.length && cleanedText[nextStart] === ' ') {
      nextStart++;
    }

    // Guarantee forward progress even on adversarial input with no spaces
    if (nextStart <= startIndex) {
      nextStart = Math.min(cleanedText.length, startIndex + Math.max(1, chunkSize - overlap));
    }

    startIndex = nextStart;
  }

  return chunks;
};
