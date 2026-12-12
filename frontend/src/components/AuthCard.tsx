import type { FormEvent, ReactNode } from 'react';

interface AuthCardProps {
  title: string;
  onSubmit: () => void;
  serverError: string | null;
  children: ReactNode;
  footer: ReactNode;
}

/** Shared frame for the login and register forms. */
export function AuthCard({ title, onSubmit, serverError, children, footer }: AuthCardProps) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <section className="mx-auto w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
      <form noValidate onSubmit={handleSubmit} className="mt-6 space-y-4">
        {serverError && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {serverError}
          </p>
        )}
        {children}
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">{footer}</p>
    </section>
  );
}
