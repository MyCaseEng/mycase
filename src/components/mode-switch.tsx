"use client";
import { useTransition } from "react";
import { switchMode } from "@/app/(app)/switch-actions";
import type { Mode } from "@/lib/office-cookie";

// For an office that practises both: «الخبرة | التحكيم». Each side has its own home page, cases and alerts;
// the account, the team, the mailbox and the subscription are the same.
export default function ModeSwitch({ mode }: { mode: Mode }) {
  const [pending, start] = useTransition();
  const btn = (m: Mode, label: string) => (
    <button
      type="button"
      disabled={pending}
      aria-pressed={mode === m}
      onClick={() => mode !== m && start(() => switchMode(m))}
      className={`rounded-md px-3 py-1 text-sm transition ${mode === m ? "bg-brand font-semibold text-white" : "text-muted hover:text-foreground"}`}
    >
      {label}
    </button>
  );
  return (
    <div className={`flex items-center gap-0.5 rounded-lg border border-line bg-white p-0.5 ${pending ? "opacity-60" : ""}`} role="group" aria-label="الخبرة أو التحكيم">
      {btn("expertise", "الخبرة")}
      {btn("arbitration", "التحكيم")}
    </div>
  );
}
