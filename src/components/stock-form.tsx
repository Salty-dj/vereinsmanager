"use client";
import { useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { saveStock } from "@/app/(portal)/lager/actions";
import type { StockInput } from "@/lib/stock-input";

export function StockForm({
  operation,
  label,
  variant = "outline",
  compact = false,
  confirm,
  children,
}: {
  operation: StockInput["operation"];
  label: string;
  variant?: "default" | "outline";
  compact?: boolean;
  /** Sicherheitsabfrage vor dem Absenden, z. B. beim Stornieren. */
  confirm?: string;
  children?: ReactNode;
}) {
  const [state, action, pending] = useActionState(saveStock, {});
  return (
    <form
      action={action}
      className={compact ? "stock-inline" : "stack"}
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
      <Button
        type="submit"
        disabled={pending}
        variant={variant}
        className="self-start"
      >
        {pending ? "Wird gespeichert …" : label}
      </Button>
    </form>
  );
}
