import dns from "node:dns";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { Agent, type Dispatcher, fetch, type Response } from "undici";

const MAX_REDIRECTS = 3;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const TIMEOUT_MS = 10_000;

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

export class RegistryFetchError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function isPrivateAddress(address: string, family: number) {
  return privateAddresses.check(address, family === 6 ? "ipv6" : "ipv4");
}

function publicAddressError() {
  return new RegistryFetchError(
    "Registry URLs must point to a public address",
    400,
  );
}

const publicLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) {
      callback(error, "");
      return;
    }

    const [first] = addresses;
    if (
      !first ||
      addresses.some(({ address, family }) => isPrivateAddress(address, family))
    ) {
      callback(publicAddressError(), "");
      return;
    }

    if (options.all) {
      callback(null, addresses);
    } else {
      callback(null, first.address, first.family);
    }
  });
};

// Checking addresses in the connect lookup, not before the fetch, means a
// host can't resolve public for the check and private for the connection.
export function createRegistryAgent() {
  return new Agent({ connect: { lookup: publicLookup } });
}

const registryAgent = createRegistryAgent();

function assertPublicUrl(url: URL) {
  if (url.protocol !== "https:") {
    throw new RegistryFetchError("Registry URLs must use https", 400);
  }

  if (url.username || url.password) {
    throw new RegistryFetchError(
      "Registry URLs can't include credentials",
      400,
    );
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const family = isIP(hostname);
  if (family && isPrivateAddress(hostname, family)) {
    throw publicAddressError();
  }
}

function toFetchError(error: unknown, hostname: string) {
  for (let cause = error; cause instanceof Error; cause = cause.cause) {
    if (cause instanceof RegistryFetchError) return cause;
    if ("code" in cause && cause.code === "ENOTFOUND") {
      return new RegistryFetchError(`Couldn't resolve ${hostname}`, 400);
    }
  }
  return new RegistryFetchError("Registry didn't respond", 504);
}

async function readText(response: Response) {
  const length = Number(response.headers.get("content-length"));
  if (length > MAX_RESPONSE_BYTES) {
    await response.body?.cancel();
    throw new RegistryFetchError("Registry response is too large", 502);
  }
  if (!response.body) return "";

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;

    size += value.byteLength;
    if (size > MAX_RESPONSE_BYTES) {
      await reader.cancel();
      throw new RegistryFetchError("Registry response is too large", 502);
    }
    chunks.push(value);
  }

  return new TextDecoder().decode(Buffer.concat(chunks));
}

export async function fetchRegistryJson(
  input: string,
  dispatcher: Dispatcher = registryAgent,
): Promise<unknown> {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new RegistryFetchError("Please provide a valid URL", 400);
  }

  const signal = AbortSignal.timeout(TIMEOUT_MS);

  for (let redirects = 0; ; redirects++) {
    assertPublicUrl(url);

    let response: Response;
    try {
      response = await fetch(url, {
        dispatcher,
        redirect: "manual",
        signal,
      });
    } catch (error) {
      throw toFetchError(error, url.hostname);
    }

    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      const location = response.headers.get("location");
      if (!location || redirects >= MAX_REDIRECTS) {
        throw new RegistryFetchError("Registry redirected too many times", 502);
      }
      url = new URL(location, url);
      continue;
    }

    if (!response.ok) {
      await response.body?.cancel();
      throw new RegistryFetchError(
        `Failed to fetch from registry: ${response.statusText}`,
        response.status,
      );
    }

    let text: string;
    try {
      text = await readText(response);
    } catch (error) {
      throw toFetchError(error, url.hostname);
    }

    try {
      return JSON.parse(text);
    } catch {
      throw new RegistryFetchError("Registry response isn't valid JSON", 502);
    }
  }
}
