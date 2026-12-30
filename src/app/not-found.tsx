import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-sm font-medium text-slate-600">404</p>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
        Page not found
      </h1>
      <p className="max-w-md text-slate-600">
        The page you are looking for does not exist.
      </p>
      <Link
        href="/"
        prefetch={false}
        className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
      >
        Go to the home page
      </Link>
    </main>
  );
}
