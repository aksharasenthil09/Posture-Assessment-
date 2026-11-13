import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type StepProgressStep = {
  label: string;
  to?: string;
};

export function StepProgress({
  steps,
  currentIndex,
}: {
  steps: StepProgressStep[];
  currentIndex: number;
}) {
  return (
    <nav aria-label="Assessment workflow" className="mb-8">
      <ol className="flex items-center gap-2">
        {steps.map((step, index) => {
          const completed = index < currentIndex;
          const active = index === currentIndex;
          const isLast = index === steps.length - 1;

          return (
            <li key={step.label} className="flex flex-1 items-center">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold transition-colors",
                    completed
                      ? "border border-[#39FF14]/40 bg-white"
                      : active
                        ? "bg-primary text-primary-foreground"
                        : "border border-border bg-background text-muted-foreground"
                  )}
                >
                  {completed ? (
                    <Check className="check-fluor h-4 w-4" strokeWidth={3} />
                  ) : (
                    index + 1
                  )}
                </span>
                <span
                  className={cn(
                    "hidden max-w-[9rem] text-sm font-medium leading-tight whitespace-normal sm:block text-heading",
                  )}
                >
                  {step.label}
                </span>
              </div>
              {!isLast && (
                <div
                  className={cn(
                    "mx-2 h-0.5 flex-1 rounded-full sm:mx-3",
                    completed ? "bg-green" : "bg-border"
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
