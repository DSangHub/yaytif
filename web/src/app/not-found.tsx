export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <p className="font-display text-sm font-semibold uppercase tracking-[0.2em] text-emerald-300">
        Yaytif
      </p>
      <h1 className="font-display mt-3 text-3xl font-semibold text-white">
        Page not found
      </h1>
      <p className="mt-3 text-slate-300">
        That route is not part of the Yaytif web surface.
      </p>
      <a
        href="/"
        className="mt-8 inline-flex w-fit rounded-md bg-emerald-400 px-5 py-2.5 text-sm font-semibold text-slate-950"
      >
        Home
      </a>
    </main>
  );
}
