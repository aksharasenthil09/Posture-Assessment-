import { Check } from "lucide-react";

export function CompletedBadge({ label = "Completed" }: { label?: string }) {
  return (
    <span className="badge-completed" aria-label={label}>
      <Check className="h-3 w-3" strokeWidth={3} />
      {label}
    </span>
  );
}
