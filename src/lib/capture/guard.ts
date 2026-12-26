import { lookup } from "node:dns/promises";
import { createServer, request as httpRequest } from "node:http";
import { connect, isIP, type AddressInfo, type Socket } from "node:net";
import type { Duplex } from "node:stream";
import { isPublicAddress } from "./address";

export interface GuardOptions {
  /** Decides whether the browser may connect to an address. Defaults to public addresses only. */
  allowAddress?: (address: string, port: number) => boolean;
  /** Resolves a hostname to every address it has. Defaults to the system resolver. */
  resolve?: (hostname: string) => Promise<string[]>;
}

export interface Guard {
  /** Address to give the browser as its proxy. */
  url: string;
  /** Whether a connection to this URL's host and port was refused. */
  hasBlocked(url: URL): boolean;
  /** Drops every connection and refuses new ones. */
  cut(): void;
  close(): Promise<void>;
}

class BlockedError extends Error {}

const systemResolve = async (hostname: string) =>
  (await lookup(hostname, { all: true, order: "ipv4first" })).map(({ address }) => address);

function target(url: URL) {
  return {
    hostname: url.hostname.replace(/^\[|\]$/g, ""),
    port: Number(url.port) || (url.protocol === "https:" ? 443 : 80),
  };
}

/**
 * Starts a local proxy that keeps the browser away from private networks (SSRF).
 *
 * Checking the URL up front is not enough: a page can redirect, load subresources, or change its DNS
 * record between the check and the connection. Here every connection the browser makes is resolved
 * once, checked, and opened to the exact address that was checked.
 */
export async function startGuard({
  allowAddress = isPublicAddress,
  resolve = systemResolve,
}: GuardOptions = {}): Promise<Guard> {
  const blocked = new Set<string>();
  const sockets = new Set<Duplex>();

  let isCut = false;

  const track = (socket: Duplex) => {
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
  };

  async function checkedAddress(hostname: string, port: number): Promise<string> {
    const addresses = isIP(hostname) ? [hostname] : await resolve(hostname);
    const [first] = addresses;
    if (first === undefined) throw new Error(`${hostname} has no address`);
    if (isCut) throw new Error("The network has been cut");
    if (!addresses.every((address) => allowAddress(address, port))) {
      blocked.add(`${hostname}:${port}`);
      throw new BlockedError(`${hostname} is not a public address`);
    }
    return first;
  }

  // Plain HTTP arrives as a request for an absolute URL. Refusals drop the connection rather than
  // answer, so that the browser reports a failure instead of showing the proxy's page as the site.
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "");
      if (url.protocol !== "http:") throw new Error("Unsupported protocol");
      const { hostname, port } = target(url);
      const address = await checkedAddress(hostname, port);

      const headers = { ...req.headers };
      delete headers["proxy-connection"];
      const upstream = httpRequest({
        host: address,
        port,
        method: req.method,
        path: url.pathname + url.search,
        headers,
        agent: false,
      });
      upstream.on("response", (response) => {
        res.writeHead(response.statusCode ?? 502, response.headers);
        response.on("error", () => res.destroy());
        response.pipe(res);
      });
      upstream.on("error", () => res.destroy());
      res.on("close", () => upstream.destroy());
      req.pipe(upstream);
    } catch {
      res.destroy();
    }
  });

  // HTTPS and WebSockets arrive as CONNECT requests for a tunnel.
  server.on("connect", async (req, client: Duplex, head: Buffer) => {
    client.on("error", () => client.destroy());
    try {
      const { hostname, port } = target(new URL(`https://${req.url}`));
      const address = await checkedAddress(hostname, port);
      if (client.destroyed) return;

      const upstream = connect(port, address);
      track(upstream);
      upstream.on("connect", () => {
        client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        upstream.write(head);
        upstream.pipe(client).pipe(upstream);
      });
      upstream.on("error", () => client.destroy());
      upstream.on("close", () => client.destroy());
      client.on("close", () => upstream.destroy());
    } catch (error) {
      client.end(`HTTP/1.1 ${error instanceof BlockedError ? "403 Forbidden" : "502 Bad Gateway"}\r\n\r\n`);
    }
  });

  server.on("connection", (socket: Socket) => track(socket));

  await new Promise<void>((ready, fail) => {
    server.once("error", fail);
    server.listen(0, "127.0.0.1", ready);
  });

  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    hasBlocked(url) {
      const { hostname, port } = target(url);
      return blocked.has(`${hostname}:${port}`);
    },
    cut() {
      isCut = true;
      for (const socket of sockets) socket.destroy();
    },
    close: () =>
      new Promise((done) => {
        server.close(() => done());
        for (const socket of sockets) socket.destroy();
      }),
  };
}
