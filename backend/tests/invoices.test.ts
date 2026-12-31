import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, test, vi, type Mock } from "vitest";
import { env } from "../src/config/env.js";
import { completeRefund, finalizePaidOrder } from "../src/services/orders.js";
import { mailer } from "../src/services/mail.js";
import { runOutbox } from "../src/services/outbox.js";
import { as, clear, connect, disconnect, fakeGateways, makeProduct, makeShopper, Order, OutboxJob, Product, User } from "./helpers/app.js";

/* A minimal stand-in for S3 that keeps what is uploaded. */
let s3: Server;
let failing = false;
const files = new Map<string, { body: Buffer; headers: IncomingHttpHeaders }>();

beforeAll(async () => {
  s3 = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    if (failing) return void res.writeHead(403).end();
    files.set(req.url!.split("?")[0]!, { body: Buffer.concat(chunks), headers: req.headers });
    res.end();
  });
  await Promise.all([connect(), new Promise<void>((resolve) => { s3.listen(0, "127.0.0.1", resolve); })]);
  Object.assign(env, {
    S3_BUCKET: "invoices-test", S3_ENDPOINT: `http://127.0.0.1:${(s3.address() as AddressInfo).port}`,
    AWS_ACCESS_KEY_ID: "fake", AWS_SECRET_ACCESS_KEY: "fake",
  });
});
let send: Mock<typeof mailer.sendOrderConfirmation>;
beforeEach(async () => {
  await clear();
  files.clear();
  failing = false;
  fakeGateways();
  send = vi.spyOn(mailer, "sendOrderConfirmation").mockResolvedValue(undefined);
});
afterAll(async () => { s3.close(); await disconnect(); });

/** Checks out one lamp and confirms the payment. */
const buy = async (username = "sam") => {
  const product = await makeProduct();
  const address = await makeShopper(username, product._id, 1);
  const { body } = await as(username).post("/payments/stripe/create-intent", address);
  await finalizePaidOrder(body.orderId, "pi_1");
  return (await Order.findById(body.orderId))!;
};

test("a paid order gets an invoice, and only its customer gets a five-minute link", async () => {
  const order = await buy();
  expect((await as("sam").get(`/orders/${order.id}/invoice`)).status).toBe(404); // not made yet
  await runOutbox();

  const stored = files.get(`/invoices-test/invoices/${order.id}.pdf`)!;
  expect(stored.headers["content-type"]).toBe("application/pdf");
  expect(stored.body.subarray(0, 5).toString()).toBe("%PDF-");

  const { status, body } = await as("sam").get(`/orders/${order.id}/invoice`);
  expect(status).toBe(200);
  const url = new URL(body.url);
  expect(url.pathname).toBe(`/invoices-test/invoices/${order.id}.pdf`);
  expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
  expect(url.searchParams.get("X-Amz-Signature")).toBeTruthy();
  expect((await as("eve").get(`/orders/${order.id}/invoice`)).status).toBe(404);
});

test("a failed upload is tried again and doesn't hold up the email", async () => {
  failing = true;
  const order = await buy();
  await runOutbox();
  expect(send).toHaveBeenCalledTimes(1);
  expect((await Order.findById(order.id))!.invoiceKey).toBeUndefined();

  failing = false;
  await OutboxJob.updateMany({ job: "invoice" }, { runAt: new Date() });
  await runOutbox();
  expect((await Order.findById(order.id))!.invoiceKey).toBe(`invoices/${order.id}.pdf`);
  expect(send).toHaveBeenCalledTimes(1);
});

test("the confirmation goes once to the customer, even with two servers working", async () => {
  const order = await buy();
  await Promise.all([runOutbox(), runOutbox(), runOutbox()]);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]![0]).toBe("sam@example.com");
  expect(send.mock.calls[0]![1].id).toBe(order.id);
});

test("no confirmation for a refunded or day-old order, or a customer without an email", async () => {
  const refunded = await buy("ana");
  await completeRefund(refunded._id);
  const old = await buy("ben");
  await Order.updateOne({ _id: old._id }, { paidAt: new Date(Date.now() - 25 * 60 * 60 * 1000) });
  await buy("cat");
  await User.updateOne({ username: "cat" }, { $unset: { email: 1 } });
  await runOutbox();
  expect(send).not.toHaveBeenCalled();
  expect(await OutboxJob.countDocuments({ job: "email", doneAt: null })).toBe(0);
});

test("no jobs are saved when the payment can't be completed", async () => {
  const order = await buy();
  await OutboxJob.deleteMany({});
  // The hold has run out and the lamp is gone, so the money goes back
  await Order.updateOne({ _id: order._id }, { paymentStatus: "unpaid", status: "cancelled", stockReserved: false });
  await Product.updateMany({}, { stock: 0 });
  await finalizePaidOrder(order._id, "pi_2");
  expect((await OutboxJob.find()).map((j) => `${j.event}:${j.job}`)).toEqual(["refunded:report"]);
});
