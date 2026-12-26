import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";

export interface FixtureServer {
  port: number;
  url: (path: string) => string;
  /** Paths requested so far. */
  requests: string[];
  close: () => Promise<void>;
}

/** Serves fixture pages by path. A function handles its own response; a string is sent as HTML. */
export async function serveFixtures(
  routes: Record<string, string | RequestListener>,
): Promise<FixtureServer> {
  const requests: string[] = [];
  const server = createServer((req, res) => {
    const path = req.url ?? "";
    requests.push(path);
    const route = routes[path];
    if (typeof route === "function") return void route(req, res);
    res.writeHead(route === undefined ? 404 : 200, { "content-type": "text/html; charset=utf-8" });
    res.end(route ?? "Not found");
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  const { port } = server.address() as AddressInfo;
  return {
    port,
    requests,
    url: (path) => `http://127.0.0.1:${port}${path}`,
    close: () =>
      new Promise((done) => {
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}
