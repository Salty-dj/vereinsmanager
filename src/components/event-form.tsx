"use client";
import { useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { saveEvent } from "@/app/(portal)/veranstaltungen/actions";
import type { EventInput } from "@/lib/event-input";

/** Formular für Veranstaltungen (gleicher Aufbau wie bei Aufgaben). */
export function EventForm({
  operation,
  label,
  variant = "outline",
  compact = false,
  confirm,
  className,
  children,
}: {
  operation: EventInput["operation"];
  label: string;
  variant?: "default" | "outline";
  compact?: boolean;
  confirm?: string;
  className?: string;
  children?: ReactNode;
}) {
  const [state, action, pending] = useActionState(saveEvent, {});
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
