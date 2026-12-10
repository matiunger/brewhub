import Link from "next/link";
import { toolItems } from "@/components/tools/tool-items";

export default function ToolsPage() {
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-6 text-2xl font-bold">Tools</h1>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {toolItems.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            className="flex flex-col items-center gap-3 rounded-xl border bg-card p-6 text-center shadow-sm transition hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
          >
            <t.icon className="h-9 w-9 text-amber-600" />
            <span className="text-sm font-semibold">{t.label}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
