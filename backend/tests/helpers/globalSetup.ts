import { existsSync } from "node:fs";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  interface ProvidedContext { mongoUri: string }
}

// Use an installed mongod when there is one, so tests need no download.
const installed = [process.env.MONGOD_BINARY, "C:/Program Files/MongoDB/Server/6.0/bin/mongod.exe", "/usr/bin/mongod"]
  .find((path) => path && existsSync(path));

export default async function setup(project: TestProject) {
  // Transactions need a replica set, so this starts a one-member set.
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
    binary: installed ? { systemBinary: installed, checkMD5: false } : { version: "7.0.14" },
  });
  project.provide("mongoUri", replSet.getUri());
  return () => replSet.stop();
}
