// Solana RPC reads for the Security Integrity dimension. Verified live against
// a public RPC endpoint on 2026-12-08 using getAccountInfo(jsonParsed) — the
// response shape below (result.value.data.parsed.info) is confirmed real, not
// a guess from docs.

// Token-2022 extensions worth flagging per blueprint §4.3 — validate wording
// with the quant workstream before shipping copy that names these to users.
const CONCERNING_EXTENSIONS = new Set([
  "transferFeeConfig",
  "permanentDelegate",
  "defaultAccountState",
]);

export interface MintSecurityInfo {
  mint: string;
  tokenProgram: "spl-token" | "spl-token-2022" | "unknown";
  mintAuthorityEnabled: boolean;
  freezeAuthorityEnabled: boolean;
  concerningExtensions: string[];
}

interface ParsedMintAccountInfo {
  mintAuthority: string | null;
  freezeAuthority: string | null;
  extensions?: { extension: string }[];
}

interface RpcGetAccountInfoResponse {
  result?: {
    value: {
      data: {
        parsed?: { type?: string; info?: ParsedMintAccountInfo };
        program?: string;
      };
    } | null;
  };
  error?: { message?: string };
}

/**
 * Reads mint and freeze authority (and flagged Token-2022 extensions) directly
 * from chain state for one mint. Returns null if the account isn't a mint.
 */
export async function getMintSecurityInfo(
  mintAddress: string,
  rpcUrl: string,
): Promise<MintSecurityInfo | null> {
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: "ltse-mint-security",
      method: "getAccountInfo",
      params: [mintAddress, { encoding: "jsonParsed" }],
    }),
  });

  if (!res.ok) {
    throw new Error(`RPC getAccountInfo failed: ${res.status}`);
  }

  const json = (await res.json()) as RpcGetAccountInfoResponse;
  if (json.error) {
    throw new Error(`RPC error: ${json.error.message ?? "unknown"}`);
  }

  const value = json.result?.value;
  if (!value) return null;

  const parsed = value.data.parsed;
  if (!parsed || parsed.type !== "mint" || !parsed.info) return null;

  const program = value.data.program;
  const tokenProgram: MintSecurityInfo["tokenProgram"] =
    program === "spl-token" ? "spl-token" : program === "spl-token-2022" ? "spl-token-2022" : "unknown";

  const concerningExtensions = (parsed.info.extensions ?? [])
    .map((e) => e.extension)
    .filter((name) => CONCERNING_EXTENSIONS.has(name));

  return {
    mint: mintAddress,
    tokenProgram,
    mintAuthorityEnabled: parsed.info.mintAuthority !== null,
    freezeAuthorityEnabled: parsed.info.freezeAuthority !== null,
    concerningExtensions,
  };
}
