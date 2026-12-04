"use client";
import { useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { saveTill } from "@/app/(portal)/theke/actions";
import type { TillInput } from "@/lib/till-input";

/** Formular für Theke und Finanzen (gleicher Aufbau wie bei Veranstaltungen). */
export function TillForm({
  operation,
  label,
  variant = "outline",
  compact = false,
  confirm,
  className,
  children,
}: {
  operation: Exclude<TillInput["operation"], "sell">;
  label: string;
  variant?: "default" | "outline";
  compact?: boolean;
  confirm?: string;
  className?: string;
  children?: ReactNode;
}) {
  const [state, action, pending] = useActionState(saveTill, {});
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
      </div>
    </form>
  );
}
