export const metadata = { title: "Privacy · LTSE" };

export default function PrivacyPage() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-8 py-20">
      <p className="font-mono text-xs text-zinc-500">// privacy</p>
      <h1 className="font-mono text-2xl text-zinc-900 dark:text-zinc-50">Privacy</h1>
      <div className="flex flex-col gap-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
        <p>
          LTSE scans public Solana addresses. It never asks for a private key,
          seed phrase, or wallet signature, and it cannot move or spend funds.
        </p>
        <p>
          When you paste an address, LTSE sends it to on-chain data providers
          (Helius, CoinGecko) to read balances, authority flags, and liquidity
          data. That address and the resulting scan are not stored after your
          session ends. LTSE does not use cookies, run analytics, or track
          individual users.
        </p>
        <p>
          A wallet address is public by design on Solana. Scanning one does
          not expose anything that isn&apos;t already visible to anyone with
          a block explorer.
        </p>
        <p>
          If you have questions about this, open an issue on the{" "}
          <a
            href="https://github.com/Sage-senpai/L.T.S.E"
            target="_blank"
            rel="noreferrer"
            className="underline hover:text-zinc-900 dark:hover:text-zinc-200"
          >
            source repository
          </a>
          .
        </p>
      </div>
    </div>
  );
}
