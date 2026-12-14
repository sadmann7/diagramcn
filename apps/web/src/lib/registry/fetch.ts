import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

const MAX_REDIRECTS = 3;
const MAX_ITEM_BYTES = 1024 * 1024;
/** Indexes list every item a registry has, so they outgrow single items. */
export const MAX_INDEX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const REVALIDATE_SECONDS = 300;

export class RegistryFetchError extends Error {
  status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = "RegistryFetchError";
    this.status = status;
  }
}

const privateAddresses = new BlockList();

for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  privateAddresses.addSubnet(network, prefix, "ipv4");
}

for (const [network, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96],
  ["64:ff9b:1::", 48],
  ["2002::", 16],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  privateAddresses.addSubnet(network, prefix, "ipv6");
}

export function getIsPrivateAddress(address: string) {
  return privateAddresses.check(address, isIP(address) === 6 ? "ipv6" : "ipv4");
}

async function assertPublicUrl(url: URL) {
  if (url.protocol !== "https:") {
    throw new RegistryFetchError(`Unsupported protocol: ${url.protocol}`);
  }
  if (url.username || url.password) {
    throw new RegistryFetchError("URLs with credentials are not allowed");
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (hostname === "localhost" || hostname.endsWith(".localhost")) {
    throw new RegistryFetchError("Local addresses are not allowed");
  }

  const addresses = isIP(hostname)
    ? [{ address: hostname }]
    : await lookup(hostname, { all: true }).catch(() => {
        throw new RegistryFetchError(`Could not resolve host ${hostname}`);
      });

  if (addresses.some(({ address }) => getIsPrivateAddress(address))) {
    throw new RegistryFetchError("Private network addresses are not allowed");
  }
}

async function readBody(response: Response, maxBytes: number) {
  const reader = response.body?.getReader();
  if (!reader) return "";

  const decoder = new TextDecoder();
  let size = 0;
  let text = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new RegistryFetchError(
        `Response is larger than ${maxBytes / 1024 / 1024}MB`,
      );
    }
    text += decoder.decode(value, { stream: true });
  }

  return text + decoder.decode();
}

/**
 * Fetches JSON from a public https URL. Blocks private networks, follows a limited
 * number of redirects (re-validating each hop), and caps time and size.
 */
export async function fetchPublicJson(
  input: string,
  {
    maxBytes = MAX_ITEM_BYTES,
    isFresh = false,
  }: {
    maxBytes?: number;
    /** Skips the cache, which serves the previous response once it expires. */
    isFresh?: boolean;
  } = {},
): Promise<unknown> {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new RegistryFetchError(`Invalid URL: ${input}`);
  }

  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    await assertPublicUrl(url);

    const response = await fetch(url, {
      redirect: "manual",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...(isFresh
        ? { cache: "no-store" }
        : { next: { revalidate: REVALIDATE_SECONDS } }),
    }).catch((error: unknown) => {
      const reason = error instanceof Error ? error.message : "network error";
      throw new RegistryFetchError(`Request failed: ${reason}`);
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new RegistryFetchError("Redirect without location");
      }
      url = new URL(location, url);
      continue;
    }

    if (!response.ok) {
      throw new RegistryFetchError(
        `HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ""}`,
        response.status,
      );
    }

    const text = await readBody(response, maxBytes);
    try {
      return JSON.parse(text);
    } catch {
      throw new RegistryFetchError("Response is not valid JSON");
    }
  }

  throw new RegistryFetchError("Too many redirects");
}
