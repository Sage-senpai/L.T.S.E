import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-8 text-center font-mono">
      <p className="text-sm text-zinc-500">// 404</p>
      <h1 className="text-2xl text-zinc-900 dark:text-zinc-50">
        <span className="text-red-500">[CRIT]</span> address not found
      </h1>
      <p className="max-w-sm text-sm text-zinc-500 dark:text-zinc-400">
        That route doesn&apos;t resolve to anything LTSE can scan.
      </p>
      <Link
        href="/"
        className="mt-2 rounded-sm border border-zinc-900 px-4 py-2 text-[13px] text-zinc-900 transition-colors hover:bg-zinc-900 hover:text-zinc-50 dark:border-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-100 dark:hover:text-zinc-900"
      >
        back to scanner
      </Link>
    </div>
  );
}
