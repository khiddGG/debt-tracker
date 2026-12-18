"use client";
import { useFormStatus } from "react-dom";

type Props = {
  children: React.ReactNode;
  message: string;
  className?: string;
  type?: "submit" | "button";
  pendingLabel?: string;
};

export function ConfirmSubmitButton({ children, message, className = "btn btn-outline-danger btn-sm", type = "submit", pendingLabel = "Working..." }: Props) {
  const { pending } = useFormStatus();
  return (
    <button
      type={type}
      className={className}
      disabled={pending}
      aria-busy={pending}
      onClick={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}

export function PendingSubmitButton({ children, className = "btn btn-primary", pendingLabel = "Working..." }: Omit<Props, "message" | "type">) {
  const { pending } = useFormStatus();
  return <button type="submit" className={className} disabled={pending} aria-busy={pending}>{pending ? pendingLabel : children}</button>;
}
