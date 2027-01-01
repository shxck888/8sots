"use client";

import { useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";

export function AdvanceForm({ action, children, className, submitLabel }: {
  action: (data: FormData) => Promise<string | { href: string }>;
  children: ReactNode;
  className?: string;
  submitLabel: string;
}) {
  const router = useRouter();
  const inFlight = useRef(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const data = new FormData(event.currentTarget);
    inFlight.current = true;
    setError("");
    setSaved(false);
    startTransition(async () => {
      try {
        const result = await action(data);
        if (typeof result === "string") {
          setError(result);
          setSaved(result === "");
        } else {
          router.push(result.href);
        }
      } catch {
        setError("連線中斷，請用同一張表單重試，或重新整理確認結果。");
      } finally {
        inFlight.current = false;
      }
    });
  }

  return <form method="post" onSubmit={submit} className={className} aria-busy={pending}>
    {children}
    <button type="submit" className="admin-button primary" disabled={pending}>{pending ? "儲存中…" : submitLabel}</button>
    {error ? <p className="admin-form-error" role="alert">{error}</p> : null}
    {saved ? <p className="admin-success" role="status">已儲存。</p> : null}
  </form>;
}
