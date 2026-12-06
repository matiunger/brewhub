"use client";

import { useRef, useState } from "react";
import { ChevronRight, FileText, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { type FermentationStep } from "@/lib/brewday-types";

type StepKey = keyof FermentationStep;

const VALUE_KEYS = ["volumeL", "densityGL", "ph", "tempC", "pressureBar", "bubbleIntervalSec", "notes"] as const;

/** "2026-05-06T19:00" → "06/05 19:00" (string slicing: the value is local time, no TZ conversion). */
function formatDateTime(dt: string | null): string | null {
  if (!dt || dt.length < 16) return null;
  return `${dt.slice(8, 10)}/${dt.slice(5, 7)} ${dt.slice(11, 16)}`;
}

/** Current local time as a datetime-local value. */
function nowLocal(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

function stepLabel(step: FermentationStep, idx: number) {
  return step.id === "pitching" ? "Pitching" : `Day ${idx}`;
}

function NumField({
  label,
  value,
  onChange,
  placeholder,
  inputRef,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  placeholder?: string;
  inputRef?: React.Ref<HTMLInputElement>;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <NumberInput
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        placeholder={placeholder ?? "—"}
        className="h-10 text-base"
        ref={inputRef}
      />
    </label>
  );
}

/**
 * Mobile view of the fermentation follow-up: a compact list of readings plus a
 * dialog to add or edit one. Writes go through the same setStep/addStep/removeStep
 * as the desktop table, so autosave behaves the same.
 */
export function FermentationLogMobile({
  steps,
  pitchingDefault,
  setStep,
  addStep,
  removeStep,
}: {
  steps: FermentationStep[];
  /** datetime-local value shown for the pitching step when it has none (brew date). */
  pitchingDefault: string | null;
  setStep: (id: string, key: StepKey, val: string | number | null) => void;
  addStep: (init?: Partial<FermentationStep>) => string;
  removeStep: (id: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  // Id of a reading created from "New reading", dropped on close if left empty.
  const [newId, setNewId] = useState<string | null>(null);
  const densityRef = useRef<HTMLInputElement>(null);

  const pitching = steps.find((s) => s.id === "pitching");
  const pitchingDt = pitching?.dateTime ?? pitchingDefault;
  const pitchingMs = pitchingDt ? new Date(pitchingDt).getTime() : null;

  const editingIdx = steps.findIndex((s) => s.id === editingId);
  const editing = editingIdx >= 0 ? steps[editingIdx] : null;

  const close = () => {
    if (newId) {
      const step = steps.find((s) => s.id === newId);
      if (step && VALUE_KEYS.every((k) => step[k] == null)) removeStep(newId);
    }
    setNewId(null);
    setEditingId(null);
  };

  const startNew = () => {
    const id = addStep({ dateTime: nowLocal() });
    setNewId(id);
    setEditingId(id);
  };

  return (
    <div className="space-y-2">
      <div className="divide-y rounded-lg border">
        {steps.map((step, idx) => {
          const isPitching = step.id === "pitching";
          const dt = isPitching ? pitchingDt : step.dateTime;
          const stepMs = step.dateTime ? new Date(step.dateTime).getTime() : null;
          const hs = !isPitching && pitchingMs != null && stepMs != null ? (stepMs - pitchingMs) / 3_600_000 : null;

          const values = [
            step.densityGL != null && { k: "d", text: `${step.densityGL} g/L`, strong: true },
            step.tempC != null && { k: "t", text: `${step.tempC} °C` },
            step.ph != null && { k: "ph", text: `pH ${step.ph}` },
            step.volumeL != null && { k: "v", text: `${step.volumeL} L` },
            step.pressureBar != null && { k: "p", text: `${step.pressureBar} bar` },
            step.bubbleIntervalSec != null && { k: "b", text: `bubble ${step.bubbleIntervalSec}s` },
          ].filter(Boolean) as { k: string; text: string; strong?: boolean }[];

          return (
            <button
              key={step.id}
              type="button"
              onClick={() => setEditingId(step.id)}
              className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors active:bg-muted"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="font-medium">{stepLabel(step, idx)}</span>
                  <span className="text-muted-foreground">{formatDateTime(dt) ?? "No date"}</span>
                  {hs != null && (
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {Math.round(hs)} h · {(hs / 24).toFixed(1)} d
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs tabular-nums">
                  {values.length > 0 ? (
                    values.map((v) => (
                      <span key={v.k} className={v.strong ? "font-semibold text-foreground" : "text-muted-foreground"}>
                        {v.text}
                      </span>
                    ))
                  ) : (
                    <span className="italic text-muted-foreground">No readings</span>
                  )}
                  {step.notes && <FileText className="h-3 w-3 text-muted-foreground" />}
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          );
        })}
      </div>

      <Button type="button" variant="outline" className="h-10 w-full" onClick={startNew}>
        <Plus className="mr-1 h-4 w-4" /> New reading
      </Button>

      <Dialog open={editing != null} onOpenChange={(o) => { if (!o) close(); }}>
        {/* Anchored to the top so the on-screen keyboard doesn't cover the fields. */}
        <DialogContent
          className="top-4 translate-y-0 gap-3 p-4 sm:top-[50%] sm:translate-y-[-50%] sm:p-6"
          onOpenAutoFocus={(e) => {
            // Don't pop the date picker. New reading → straight to density; editing → no keyboard.
            e.preventDefault();
            if (newId) densityRef.current?.focus();
          }}
        >
          {editing && (
            <>
              <DialogHeader className="text-left">
                <DialogTitle>{stepLabel(editing, editingIdx)}</DialogTitle>
              </DialogHeader>

              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Date & time</span>
                <Input
                  type="datetime-local"
                  value={editing.dateTime ?? (editing.id === "pitching" ? (pitchingDefault ?? "") : "")}
                  onChange={(e) => setStep(editing.id, "dateTime", e.target.value || null)}
                  className="h-10 text-base"
                />
              </label>

              <div className="grid grid-cols-3 gap-2">
                <NumField label="Density g/L" inputRef={densityRef} value={editing.densityGL} onChange={(v) => setStep(editing.id, "densityGL", v)} />
                <NumField label="Temp °C" value={editing.tempC} onChange={(v) => setStep(editing.id, "tempC", v)} />
                <NumField label="pH" value={editing.ph} onChange={(v) => setStep(editing.id, "ph", v)} />
                <NumField label="Volume L" value={editing.volumeL} onChange={(v) => setStep(editing.id, "volumeL", v)} />
                <NumField label="Pressure bar" value={editing.pressureBar} onChange={(v) => setStep(editing.id, "pressureBar", v)} />
                <NumField label="Bubble s" value={editing.bubbleIntervalSec} onChange={(v) => setStep(editing.id, "bubbleIntervalSec", v)} />
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Notes</span>
                <Textarea
                  value={editing.notes ?? ""}
                  onChange={(e) => setStep(editing.id, "notes", e.target.value || null)}
                  placeholder="Notes…"
                  className="min-h-20 text-base"
                />
              </label>

              <div className="flex items-center justify-between gap-2 pt-1">
                {editing.id !== "pitching" ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    onClick={() => {
                      removeStep(editing.id);
                      setNewId(null);
                      setEditingId(null);
                    }}
                  >
                    <Trash2 className="mr-1 h-4 w-4" /> Delete
                  </Button>
                ) : (
                  <span />
                )}
                <Button type="button" onClick={close}>Done</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
