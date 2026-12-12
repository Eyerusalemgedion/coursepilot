import { readdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { readFileForUser } from "@/modules/files/service";
import { FeeSchema, PaymentSchema } from "./schema";
import { addPayment, addReceipt, createFee, deleteFee, deletePayment, deleteReceipt, getFee, MAX_RECEIPTS_PER_PAYMENT } from "./service";

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const PDF = new TextEncoder().encode("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

async function photoWithLocation() {
  return new Uint8Array(
    await sharp({ create: { width: 40, height: 30, channels: 3, background: "#3366cc" } })
      .jpeg()
      .withExif({ IFD0: { Artist: "Secret Name", ImageDescription: "home address" } })
      .toBuffer(),
  );
}

async function setup(email: string) {
  const user = await createTestUser(email);
  const fee = await createFee(user.id, FeeSchema.parse({ label: "Tuition", kind: "TUITION", amount: "1000", currency: "ETB", termId: "", dueDate: "", note: "" }));
  if (!fee.ok) throw new Error("setup");
  const payment = await addPayment(user.id, PaymentSchema.parse({ feeItemId: fee.id, kind: "PAYMENT", amount: "500", paidOn: "2026-12-01", method: "", reference: "", note: "" }));
  if (!payment.ok) throw new Error("setup");
  return { user, feeId: fee.id, paymentId: payment.id };
}

async function storedCount() {
  const root = process.env.FILE_STORAGE_DIR!;
  const dirs = await readdir(root).catch(() => [] as string[]);
  let n = 0;
  for (const d of dirs) n += (await readdir(path.join(root, d))).length;
  return n;
}

describe("receipts (ADR-033)", () => {
  it("stores a PDF privately and serves it only to its owner", async () => {
    const { user, feeId, paymentId } = await setup("a@example.com");
    const before = await storedCount();
    expect(await addReceipt(user.id, paymentId, { bytes: PDF, name: "C:\\fakepath\\receipt Dec.pdf" })).toEqual({ ok: true });
    const fee = (await getFee(user.id, feeId))!;
    const file = fee.payments[0].receipts[0].file;
    expect(file).toMatchObject({ originalName: "receipt Dec.pdf", mimeType: "application/pdf", sizeBytes: PDF.length });
    expect(await storedCount()).toBe(before + 1);
    const read = await readFileForUser(user.id, file.id);
    expect(Buffer.from(read!.bytes).equals(Buffer.from(PDF))).toBe(true);
    expect(read!.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("decides the type from the bytes and refuses other files", async () => {
    const { user, paymentId } = await setup("b@example.com");
    const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>");
    expect(await addReceipt(user.id, paymentId, { bytes: svg, name: "receipt.png" })).toEqual({ ok: false, reason: "wrong-type" });
    expect(await addReceipt(user.id, paymentId, { bytes: new Uint8Array(), name: "empty.pdf" })).toEqual({ ok: false, reason: "missing" });
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    big.set(PDF);
    expect(await addReceipt(user.id, paymentId, { bytes: big, name: "big.pdf" })).toEqual({ ok: false, reason: "too-large" });
    // Looks like a JPEG at the start, but isn't one.
    expect(await addReceipt(user.id, paymentId, { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), name: "x.jpg" })).toEqual({ ok: false, reason: "unreadable" });
    expect(await db.storedFile.count()).toBe(0);
  });

  it("re-encodes photos, dropping hidden metadata", async () => {
    const { user, feeId, paymentId } = await setup("c@example.com");
    const photo = await photoWithLocation();
    expect(Buffer.from(photo).includes("Secret Name")).toBe(true);
    expect(await addReceipt(user.id, paymentId, { bytes: photo, name: "IMG_0001.jpg" })).toEqual({ ok: true });
    const id = (await getFee(user.id, feeId))!.payments[0].receipts[0].file.id;
    const stored = (await readFileForUser(user.id, id))!;
    expect(stored.mimeType).toBe("image/jpeg");
    expect(stored.bytes.includes("Secret Name")).toBe(false);
    expect((await sharp(stored.bytes).metadata()).width).toBe(40);
  });

  it("limits receipts per payment", async () => {
    const { user, paymentId } = await setup("d@example.com");
    for (let i = 0; i < MAX_RECEIPTS_PER_PAYMENT; i++) expect((await addReceipt(user.id, paymentId, { bytes: PDF, name: `${i}.pdf` })).ok).toBe(true);
    expect(await addReceipt(user.id, paymentId, { bytes: PDF, name: "extra.pdf" })).toEqual({ ok: false, reason: "too-many" });
  });

  it("removes files with the receipt, the payment or the fee", async () => {
    const { user, feeId, paymentId } = await setup("e@example.com");
    const base = await storedCount();
    await addReceipt(user.id, paymentId, { bytes: PDF, name: "one.pdf" });
    await addReceipt(user.id, paymentId, { bytes: PDF, name: "two.pdf" });
    const receiptId = (await getFee(user.id, feeId))!.payments[0].receipts[0].id;
    expect(await deleteReceipt(user.id, receiptId)).toBe(true);
    expect(await db.storedFile.count({ where: { userId: user.id } })).toBe(1);
    expect(await storedCount()).toBe(base + 1);

    expect(await deletePayment(user.id, paymentId)).toBe(true);
    expect(await db.storedFile.count({ where: { userId: user.id } })).toBe(0);
    expect(await storedCount()).toBe(base);

    const again = await addPayment(user.id, PaymentSchema.parse({ feeItemId: feeId, kind: "PAYMENT", amount: "1", paidOn: "2026-12-01", method: "", reference: "", note: "" }));
    if (!again.ok) throw new Error("setup");
    await addReceipt(user.id, again.id, { bytes: PDF, name: "three.pdf" });
    expect(await deleteFee(user.id, feeId)).toBe(true);
    expect(await db.storedFile.count({ where: { userId: user.id } })).toBe(0);
    expect(await storedCount()).toBe(base);
  });

  it("never lets another student attach to, read or delete someone's receipts", async () => {
    const owner = await setup("owner@example.com");
    const other = await setup("other@example.com");
    await addReceipt(owner.user.id, owner.paymentId, { bytes: PDF, name: "mine.pdf" });
    const receipt = (await getFee(owner.user.id, owner.feeId))!.payments[0].receipts[0];

    expect(await addReceipt(other.user.id, owner.paymentId, { bytes: PDF, name: "x.pdf" })).toEqual({ ok: false, reason: "not-found" });
    expect(await readFileForUser(other.user.id, receipt.file.id)).toBeNull();
    expect(await deleteReceipt(other.user.id, receipt.id)).toBe(false);
    expect(await deletePayment(other.user.id, owner.paymentId)).toBe(false);
    expect(await deleteFee(other.user.id, owner.feeId)).toBe(false);
    expect(await readFileForUser(owner.user.id, receipt.file.id)).not.toBeNull();
  });
});
