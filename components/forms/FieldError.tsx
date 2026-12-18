export function FieldError({ message, id }: { message?: string | null; id?: string }) {
  if (!message) return null;
  return <div id={id} className="field-error" role="alert">{message}</div>;
}
