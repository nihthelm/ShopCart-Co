import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const folders = [process.env.PG_BIN, "C:/Program Files/PostgreSQL/16/bin", ...[18, 17, 16, 15, 14].map((v) => `/usr/lib/postgresql/${v}/bin`)];

const freePort = () => new Promise<number>((resolve) => {
  const server = createServer().listen(0, "127.0.0.1", () => {
    const { port } = server.address() as AddressInfo;
    server.close(() => resolve(port));
  });
});

/** Starts an empty PostgreSQL server in a temporary folder. Never touches an installed server's data. */
export const startPostgres = async () => {
  const bin = folders.find((folder) => folder && existsSync(folder));
  if (!bin) throw new Error("PostgreSQL isn't installed. Set PG_BIN to the folder that holds initdb.");
  const dir = await mkdtemp(join(tmpdir(), "shopcart-pg-"));
  const data = join(dir, "data");
  const port = await freePort();
  await run(join(bin, "initdb"), ["-D", data, "-U", "test", "-A", "trust", "-E", "UTF8", "--no-sync"]);
  const pgCtl = join(bin, "pg_ctl");
  // "ignore": on Windows the server would otherwise keep our output pipe open
  await new Promise<void>((resolve, reject) => {
    execFile(pgCtl, ["-D", data, "-l", join(dir, "log"), "-w", "-o", `-p ${port} -c listen_addresses=127.0.0.1 -c fsync=off ${process.platform === "win32" ? "" : `-c unix_socket_directories=${dir}`}`, "start"])
      .on("error", reject).on("exit", (code) => (code ? reject(new Error(`pg_ctl exited with ${code}`)) : resolve()));
  });
  return {
    url: `postgresql://test@127.0.0.1:${port}/postgres`,
    stop: async () => {
      await run(pgCtl, ["-D", data, "-m", "immediate", "-w", "stop"]);
      await rm(dir, { recursive: true, force: true, maxRetries: 5 });
    },
  };
};
