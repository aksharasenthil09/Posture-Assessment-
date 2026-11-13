import { Info } from "lucide-react";

interface ImageCaptureGuidelinesProps {
  items: string[];
}

export function ImageCaptureGuidelines({ items }: ImageCaptureGuidelinesProps) {
  return (
    <div className="mt-3 rounded-lg border border-primary/20 bg-accent p-3.5">
      <div className="mb-2 flex items-center gap-2">
        <Info className="h-4 w-4 flex-shrink-0 text-primary" />
        <p className="text-xs font-semibold text-heading">Photo Upload Guidelines</p>
      </div>
      <ul className="space-y-1.5">
        {items.map((item) => (
          <li key={item} className="flex items-start gap-2 text-xs text-foreground">
            <span className="mt-1.5 h-1 w-1 flex-shrink-0 rounded-full bg-primary" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2.5 border-t border-primary/20 pt-2 text-[11px] font-medium leading-relaxed text-heading">
        Privacy: photographs are analysed on this device only. They are never
        uploaded or stored — only anonymous measurement results are saved.
      </p>
    </div>
  );
}
