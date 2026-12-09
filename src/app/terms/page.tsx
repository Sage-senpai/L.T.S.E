export const metadata = { title: "Terms · LTSE" };

export default function TermsPage() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-8 py-20">
      <p className="font-mono text-xs text-zinc-500">// terms</p>
      <h1 className="font-mono text-2xl text-zinc-900 dark:text-zinc-50">Terms</h1>
      <div className="flex flex-col gap-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
        <p>
          LTSE is decision support, not financial advice and not a safety
          guarantee. A green badge is not a promise that a token is safe to
          hold, and a red badge is not a promise that it will lose value.
          Badges reflect on-chain signals available at scan time only.
        </p>
        <p>
          Data comes from third-party providers and can be incomplete, stale,
          or wrong. LTSE marks data as stale or unavailable when it can, but
          it cannot guarantee accuracy.
        </p>
        <p>
          You use LTSE at your own risk. The project is provided as-is, with
          no warranty of any kind, and its authors are not liable for
          decisions made based on its output.
        </p>
        <p>
          LTSE never requests a transaction or signature and cannot access or
          move funds in any wallet.
        </p>
      </div>
    </div>
  );
}
