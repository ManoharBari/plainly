import { describe, it, expect } from "vitest";
import {
  validateReportFile,
  stripImageMetadata,
  encryptBuffer,
  decryptBuffer,
  MAX_REPORT_FILE_BYTES,
} from "../index";

describe("fileSecurity and AES-256-GCM encryption", () => {
  it("validates PDF, JPEG, and PNG magic bytes", () => {
    const pdf = Buffer.from("%PDF-1.7\n...", "ascii");
    expect(validateReportFile(pdf)).toEqual({
      ok: true,
      mimeType: "application/pdf",
      size: pdf.length,
    });

    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    expect(validateReportFile(jpg)).toEqual({
      ok: true,
      mimeType: "image/jpeg",
      size: jpg.length,
    });

    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    expect(validateReportFile(png)).toEqual({
      ok: true,
      mimeType: "image/png",
      size: png.length,
    });
  });

  it("rejects empty files, >10MB files, and spoofed extensions", () => {
    expect(validateReportFile(Buffer.alloc(0))).toEqual({
      ok: false,
      reason: "EMPTY_FILE",
    });

    const oversized = Buffer.alloc(MAX_REPORT_FILE_BYTES + 1, 0x25);
    expect(validateReportFile(oversized)).toEqual({
      ok: false,
      reason: "FILE_TOO_LARGE",
    });

    const fakeJpg = Buffer.from("<html><script>alert(1)</script></html>", "utf8");
    expect(validateReportFile(fakeJpg)).toEqual({
      ok: false,
      reason: "UNSUPPORTED_MAGIC_BYTES",
    });
  });

  it("strips APP1 EXIF segment from JPEG", () => {
    // SOI + APP1 (EXIF, len=8) + EOI
    const soi = Buffer.from([0xff, 0xd8]);
    const app1 = Buffer.from([0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00]);
    const eoi = Buffer.from([0xff, 0xd9]);
    const withExif = Buffer.concat([soi, app1, eoi]);

    const stripped = stripImageMetadata(withExif, "image/jpeg");
    expect(stripped.equals(Buffer.concat([soi, eoi]))).toBe(true);
  });

  it("encrypts and decrypts buffers with AES-256-GCM", () => {
    const secret = Buffer.from("sensitive lab report bytes", "utf8");
    const encrypted = encryptBuffer(secret);
    expect(encrypted.equals(secret)).toBe(false);
    const decrypted = decryptBuffer(encrypted);
    expect(decrypted.equals(secret)).toBe(true);
  });
});
