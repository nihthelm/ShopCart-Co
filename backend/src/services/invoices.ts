import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import PDFDocument from "pdfkit";
import { env } from "../config/env.js";
import type { OrderDoc } from "../models/Order.js";

export const LINK_SECONDS = 5 * 60;
const INK = "#1c1c1a", MUTED = "#6b6b66", LINE = "#dcdcd6";
const LEFT = 56, RIGHT = 539, BOTTOM = 740;

const money = (value: number | null | undefined) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value ?? 0);
const day = (date: Date) => new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(date);
/** The built-in PDF fonts only cover Western European letters. */
const plain = (text: string | null | undefined) => (text ?? "").replace(/[^\n\x20-\x7e\xa0-\xff]/g, "?");

export const invoiceNumber = (order: OrderDoc) => `INV-${order.id.slice(-8).toUpperCase()}`;

/** Draws the invoice for a paid order. */
export const invoicePdf = (order: OrderDoc) => new Promise<Buffer>((resolve, reject) => {
  const pdf = new PDFDocument({ size: "A4", margin: 0, info: { Title: `Invoice ${invoiceNumber(order)}`, Author: "ShopCart Co." } });
  const chunks: Buffer[] = [];
  pdf.on("data", (chunk: Buffer) => chunks.push(chunk)).on("end", () => resolve(Buffer.concat(chunks))).on("error", reject);

  const text = (value: string, x: number, y: number, { bold = false, size = 10, color = INK, width = RIGHT - x, align = "left" as "left" | "right" } = {}) =>
    pdf.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(size).fillColor(color).text(plain(value), x, y, { width, align });
  const rule = (y: number) => pdf.moveTo(LEFT, y).lineTo(RIGHT, y).lineWidth(0.75).strokeColor(LINE).stroke();

  text("ShopCart Co.", LEFT, 56, { bold: true, size: 18 });
  text("Invoice", LEFT, 56, { size: 18, align: "right" });
  text(`${invoiceNumber(order)}\n${day(order.paidAt ?? order.createdAt)}`, LEFT, 82, { color: MUTED, align: "right" });

  const address = order.shippingAddress;
  text("Billed to", LEFT, 130, { color: MUTED });
  text([order.user, address?.street, [address?.city, address?.state, address?.zip].filter(Boolean).join(", "), address?.country].filter(Boolean).map(plain).join("  ·  "), LEFT, 146, { width: 420 });

  const heading = (y: number) => {
    text("Item", LEFT, y, { color: MUTED });
    text("Qty", 330, y, { color: MUTED, width: 40, align: "right" });
    text("Price", 380, y, { color: MUTED, width: 70, align: "right" });
    text("Amount", 460, y, { color: MUTED, width: 79, align: "right" });
    rule(y + 18);
    return y + 30;
  };
  let y = heading(200);
  for (const item of order.items) {
    const height = pdf.font("Helvetica").fontSize(10).heightOfString(plain(item.name), { width: 260 });
    if (y + height > BOTTOM) { pdf.addPage({ size: "A4", margin: 0 }); y = heading(56); }
    text(item.name, LEFT, y, { width: 260 });
    text(String(item.qty), 330, y, { width: 40, align: "right" });
    text(money(item.price), 380, y, { width: 70, align: "right" });
    text(money(item.price * item.qty), 460, y, { width: 79, align: "right" });
    y += height + 12;
  }
  rule(y);
  y += 14;
  if (y + 150 > BOTTOM + 40) { pdf.addPage({ size: "A4", margin: 0 }); y = 56; }

  const total = (label: string, value: string, bold = false) => {
    text(label, 330, y, { width: 120, bold, color: bold ? INK : MUTED });
    text(value, 440, y, { width: 99, align: "right", bold });
    y += 18;
  };
  total("Subtotal", money(order.subtotal));
  if (order.couponDiscount) total(`Discount${order.couponCode ? ` (${order.couponCode})` : ""}`, `-${money(order.couponDiscount)}`);
  total("Tax", money(order.tax));
  total("Shipping", order.shipping ? money(order.shipping) : "Free");
  y += 4;
  total("Total paid", money(order.totalAmount), true);
  if (order.chargeCurrency && order.chargeCurrency !== "USD" && order.chargeAmount) {
    text(`Charged as ${order.chargeCurrency} ${(order.chargeAmount / 100).toFixed(2)} at ${order.exchangeRate} per US dollar`, 240, y + 4, { size: 9, color: MUTED, align: "right" });
  }
  pdf.end();
});

let client: S3Client | undefined;
const s3 = () => {
  const { AWS_REGION: region, AWS_ACCESS_KEY_ID: accessKeyId, AWS_SECRET_ACCESS_KEY: secretAccessKey, S3_ENDPOINT: endpoint } = env;
  if (!accessKeyId || !secretAccessKey) throw new Error("AWS keys are not set");
  return (client ??= new S3Client({ region, credentials: { accessKeyId, secretAccessKey }, ...(endpoint && { endpoint, forcePathStyle: true }) }));
};

export const invoices = {
  get enabled() { return Boolean(env.S3_BUCKET && env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY); },

  /** Stores the invoice in the private bucket and returns its key. Repeating it replaces the same file. */
  async save(order: OrderDoc) {
    const key = `invoices/${order.id}.pdf`;
    await s3().send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Body: await invoicePdf(order), ContentType: "application/pdf" }));
    return key;
  },

  /** A download link that stops working after five minutes. */
  link: (key: string, filename: string) =>
    getSignedUrl(s3(), new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key, ResponseContentDisposition: `attachment; filename="${filename}"` }), { expiresIn: LINK_SECONDS }),
};
