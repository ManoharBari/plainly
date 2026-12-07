export const MAX_REPORT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export type AllowedReportMime = "application/pdf" | "image/jpeg" | "image/png";

export type FileValidationResult =
  | { ok: true; mimeType: AllowedReportMime; size: number }
  | { ok: false; reason: "EMPTY_FILE" | "FILE_TOO_LARGE" | "UNSUPPORTED_MAGIC_BYTES" };

/**
 * Validates file size and inspects magic bytes to determine true MIME type.
 * Never trusts client-supplied Content-Type or filename extension.
 */
export function validateReportFile(buffer: Buffer): FileValidationResult {
  if (buffer.length === 0) {
    return { ok: false, reason: "EMPTY_FILE" };
  }
  if (buffer.length > MAX_REPORT_FILE_BYTES) {
    return { ok: false, reason: "FILE_TOO_LARGE" };
  }

  // PDF: %PDF-
  if (
    buffer.length >= 5 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return { ok: true, mimeType: "application/pdf", size: buffer.length };
  }

  // JPEG: FF D8 FF
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { ok: true, mimeType: "image/jpeg", size: buffer.length };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ok: true, mimeType: "image/png", size: buffer.length };
  }

  return { ok: false, reason: "UNSUPPORTED_MAGIC_BYTES" };
}

/**
 * Strips EXIF/metadata segments from JPEG (APP1..APP15, COM) and PNG (eXIf, tEXt, zTXt, iTXt).
 * PDFs are returned unchanged.
 */
export function stripImageMetadata(buffer: Buffer, mimeType: AllowedReportMime): Buffer {
  if (mimeType === "image/jpeg") {
    return stripJpegMetadata(buffer);
  }
  if (mimeType === "image/png") {
    return stripPngMetadata(buffer);
  }
  return buffer;
}

function stripJpegMetadata(buffer: Buffer): Buffer {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return buffer;
  }

  const chunks: Buffer[] = [buffer.subarray(0, 2)]; // SOI
  let offset = 2;

  while (offset + 1 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      chunks.push(buffer.subarray(offset));
      break;
    }

    // Skip JPEG 0xFF fill bytes
    if (buffer[offset + 1] === 0xff) {
      offset += 1;
      continue;
    }

    const marker = buffer[offset + 1]!;
    // SOS (Start of Scan) or EOI -> copy rest of stream verbatim
    if (marker === 0xda || marker === 0xd9) {
      chunks.push(buffer.subarray(offset));
      break;
    }

    // Standalone markers without length
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      chunks.push(buffer.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }

    if (offset + 3 >= buffer.length) {
      chunks.push(buffer.subarray(offset));
      break;
    }

    const segmentLength = buffer.readUInt16BE(offset + 2);
    const nextOffset = offset + 2 + segmentLength;
    if (nextOffset > buffer.length) {
      chunks.push(buffer.subarray(offset));
      break;
    }

    // Strip APP1 (EXIF/XMP), APP2..APP15 (except APP0 JFIF), and COM (0xFE)
    const shouldStrip =
      (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;

    if (!shouldStrip) {
      chunks.push(buffer.subarray(offset, nextOffset));
    }
    offset = nextOffset;
  }

  return Buffer.concat(chunks);
}

function stripPngMetadata(buffer: Buffer): Buffer {
  if (buffer.length < 8) return buffer;
  const chunks: Buffer[] = [buffer.subarray(0, 8)]; // PNG signature
  let offset = 8;

  const metadataChunkTypes = new Set(["eXIf", "tEXt", "zTXt", "iTXt"]);

  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString("ascii");
    const totalChunkLength = 12 + length;

    if (offset + totalChunkLength > buffer.length) {
      chunks.push(buffer.subarray(offset));
      break;
    }

    if (!metadataChunkTypes.has(type)) {
      chunks.push(buffer.subarray(offset, offset + totalChunkLength));
    }

    offset += totalChunkLength;
    if (type === "IEND") break;
  }

  return Buffer.concat(chunks);
}
