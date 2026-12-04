"use client";
import { Check, X } from "lucide-react";
import { passwordRules } from "@/lib/password-strength";
import { cn } from "@/lib/utils";

/**
 * Live checklist of the strong-password rules. Each rule shows an icon AND the words "done" / "still needed"
 * (for screen readers), never colour alone. A short count is announced politely as the organiser types.
 */
export function PasswordChecklist({ id, password, email, name }: { id: string; password: string; email?: string; name?: string }) {
  const rules = passwordRules(password, { email, name });
  const met = rules.filter((r) => r.met).length;
  return (
    <div id={id} className="mt-2 rounded-lg border p-3 text-sm">
      <p className="font-bold">
        Strong password <span className="font-normal text-muted-foreground">({met} of {rules.length} done)</span>
      </p>
      <p className="sr-only" aria-live="polite">
        {password ? `${met} of ${rules.length} password rules done` : ""}
      </p>
      <ul className="mt-1 space-y-1">
        {rules.map((r) => (
          <li key={r.id} className={cn("flex items-start gap-2", r.met ? "text-[var(--ok)]" : "text-muted-foreground")}>
            {r.met ? <Check aria-hidden className="mt-0.5 size-4 shrink-0" /> : <X aria-hidden className="mt-0.5 size-4 shrink-0" />}
            <span>
              {r.label}
              <span className="sr-only">{r.met ? ": done" : ": still needed"}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
