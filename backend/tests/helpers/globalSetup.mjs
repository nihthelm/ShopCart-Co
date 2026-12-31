import { existsSync } from "node:fs";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";

// Use an installed mongod when there is one, so tests need no download.
const installed = [
  process.env.MONGOD_BINARY,
  "C:/Program Files/MongoDB/Server/6.0/bin/mongod.exe",
  "/usr/bin/mongod",
].find((path) => path && existsSync(path));

let replSet;

export async function setup({ provide }) {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
    binary: installed
      ? { systemBinary: installed, checkMD5: false }
      : { version: "7.0.14" },
  });
  provide("mongoUri", replSet.getUri());
}

export async function teardown() {
  await replSet?.stop();
}
