import Link from "next/link";

export default function ForbiddenPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-3xl font-medium">Access denied</h1>
      <p className="max-w-md text-base text-muted-foreground">
        Your account does not have permission to view this page.
      </p>
      <Link
        href="/"
        className="font-medium text-green transition-colors hover:text-greenHover"
      >
        Go back home
      </Link>
    </main>
  );
}
