"use client";
import { useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { saveWork } from "@/app/(portal)/aufgaben/actions";
import type { WorkInput } from "@/lib/work-input";

/** Formular für Aufgaben, Schadensmeldungen und Checklisten. */
export function WorkForm({
  operation,
  label,
  variant = "outline",
  compact = false,
  confirm,
  extra,
  className,
  children,
}: {
  operation: WorkInput["operation"];
  label: string;
  variant?: "default" | "outline";
  compact?: boolean;
  confirm?: string;
  /** Weitere Knöpfe neben dem Hauptknopf (z. B. „Abschließen“). */
  extra?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  const [state, action, pending] = useActionState(saveWork, {});
  return (
    <form
      action={action}
      className={className ?? (compact ? "stock-inline" : "stack")}
      onSubmit={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
    >
      <input type="hidden" name="operation" value={operation} />
      {children}
      {state.error && (
        <p role="alert" className="feedback error">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="feedback success">
          {state.success}
        </p>
      )}
      <div className="form-buttons">
        <Button type="submit" disabled={pending} variant={variant}>
          {pending ? "Wird gespeichert …" : label}
        </Button>
        {extra}
      </div>
    </form>
  );
}
