import "server-only";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { env } from "@/server/env";

// Fetching a URL a student typed is risky for the server: the link could point
// at the server's own network ("SSRF"). So calendar links must use https, may
// not resolve to private, loopback or link-local addresses, are re-checked on
// every redirect, and the download is capped in time and size.
//
// Known limit: the address is checked just before connecting, not by the
// connection itself, so a DNS server that answers differently a moment later
// could still slip through. Acceptable for a personal app; a hosted version
// should route these fetches through an egress proxy.

export const MAX_CALENDAR_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 3;

const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3],
] as const) blocked.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of [["::", 128], ["::1", 128], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8], ["64:ff9b::", 96]] as const) {
  blocked.addSubnet(net, prefix, "ipv6");
}

/** True for addresses on the public internet. */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) return false;
  if (family === 6) {
    // IPv4-mapped IPv6 (::ffff:10.0.0.1) is checked as the IPv4 address.
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return isPublicAddress(mapped[1]);
    return !blocked.check(address, "ipv6");
  }
  return !blocked.check(address, "ipv4");
}

export class FetchProblem extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
}

const allowPrivate = () => env().INTEGRATIONS_ALLOW_PRIVATE_URLS === "true";

/** Throws FetchProblem with a sentence a student can act on. */
async function checkUrl(url: URL) {
  if (url.username || url.password) throw new FetchProblem("Links with a user name or password in them aren't accepted.");
  if (url.protocol !== "https:" && !(url.protocol === "http:" && allowPrivate())) {
    throw new FetchProblem("The link must start with https://.");
  }
  if (allowPrivate()) return;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [host] : await lookup(host, { all: true }).then((r) => r.map((a) => a.address), () => []);
  if (addresses.length === 0) throw new FetchProblem(`Couldn't find the server ${url.hostname}. Check the link.`);
  if (!addresses.every(isPublicAddress)) throw new FetchProblem("That link points to a private network address, which CoursePilot can't read.");
}

/** Downloads a calendar file over https with the safety checks above. */
export async function fetchCalendarText(rawUrl: string): Promise<string> {
  let url = new URL(rawUrl);
  for (let hop = 0; ; hop++) {
    await checkUrl(url);
    let response: Response;
    try {
      response = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { accept: "text/calendar, */*;q=0.5", "user-agent": "CoursePilot calendar sync" },
        cache: "no-store",
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === "TimeoutError";
      throw new FetchProblem(timedOut ? `${url.hostname} took too long to answer. Try again later.` : `Couldn't reach ${url.hostname}. Try again later.`);
    }
    if (response.status >= 300 && response.status < 400 && response.headers.get("location")) {
      if (hop >= MAX_REDIRECTS) throw new FetchProblem("The link redirected too many times.");
      url = new URL(response.headers.get("location")!, url);
      continue;
    }
    if (response.status === 401 || response.status === 403 || response.status === 404) {
      throw new FetchProblem(`${url.hostname} refused the link (${response.status}). It may have expired: make a new one in Moodle and add it again.`);
    }
    if (!response.ok) throw new FetchProblem(`${url.hostname} answered with an error (${response.status}). Try again later.`);
    return readCapped(response);
  }
}

async function readCapped(response: Response): Promise<string> {
  const declared = Number(response.headers.get("content-length"));
  if (declared > MAX_CALENDAR_BYTES) throw new FetchProblem("The calendar is too large (over 2 MB).");
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_CALENDAR_BYTES) {
      await reader.cancel();
      throw new FetchProblem("The calendar is too large (over 2 MB).");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
