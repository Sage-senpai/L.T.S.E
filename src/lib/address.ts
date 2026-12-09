import bs58 from "bs58";

// Charset/length regex alone isn't enough — plenty of strings pass it without
// decoding to a real 32-byte pubkey (confirmed live during QA: such a string
// reached Helius and came back as a generic provider error, misleadingly
// reported to the user as "provider unavailable" instead of "bad address").
export function isValidSolanaAddress(address: string): boolean {
  try {
    return bs58.decode(address).length === 32;
  } catch {
    return false;
  }
}
