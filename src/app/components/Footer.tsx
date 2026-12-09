import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-zinc-200 px-8 py-10 dark:border-zinc-800">
      <div className="mx-auto flex max-w-5xl flex-col gap-4 text-xs text-zinc-500 dark:text-zinc-500 sm:flex-row sm:items-center sm:justify-between">
        <p className="font-mono">
          LTSE <span className="text-zinc-400 dark:text-zinc-600">/ɛl-tiː-ɛs-iː/</span> &middot;
          decision support, not a safety guarantee
        </p>
        <nav className="flex gap-5 font-mono">
          <Link href="/privacy" className="hover:text-zinc-900 dark:hover:text-zinc-200">
            privacy
          </Link>
          <Link href="/terms" className="hover:text-zinc-900 dark:hover:text-zinc-200">
            terms
          </Link>
          <a
            href="https://github.com/Sage-senpai/L.T.S.E"
            target="_blank"
            rel="noreferrer"
            className="hover:text-zinc-900 dark:hover:text-zinc-200"
          >
            source
          </a>
        </nav>
      </div>
    </footer>
  );
}
