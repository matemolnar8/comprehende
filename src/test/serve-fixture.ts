import type { Server } from "node:http";
import { afterAll } from "vite-plus/test";
import { tempRoots } from "./temp-roots.ts";

/** Folders and servers to clean up after the tests of the calling file. */
export function trackServeFixture() {
  const roots = tempRoots();
  const servers: Server[] = [];
  // `afterAll` hooks run last to first, so the servers close before their folders go.
  afterAll(() =>
    Promise.all(
      servers.map(
        (server) =>
          new Promise<void>((resolve, reject) => {
            server.close((error) => (error ? reject(error) : resolve()));
          }),
      ),
    ),
  );
  return { roots, servers };
}
