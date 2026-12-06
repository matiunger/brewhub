"use client";

import { useState } from "react";
import { Ellipsis, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Single "actions" button that reveals the batch action icons (export, copy, delete) next to it. */
export function BatchActions({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex items-center gap-2">
      <div
        className={cn(
          "flex items-center gap-2 transition-all duration-150",
          open ? "opacity-100" : "pointer-events-none w-0 overflow-hidden opacity-0"
        )}
        aria-hidden={!open}
      >
        {children}
      </div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={open ? "Hide actions" : "Actions"}
        aria-expanded={open}
        title="Actions"
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <X className="h-4 w-4" /> : <Ellipsis className="h-4 w-4" />}
      </Button>
    </div>
  );
}
