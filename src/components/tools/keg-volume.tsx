"use client";

import { useState } from "react";
import { Beer } from "lucide-react";
import { NumberInput } from "@/components/ui/number-input";
import { kegTotalWeightG, kegVolumeL } from "@/lib/calculations";
import { Field, QuickButton, ResultCard, Segmented, ToolHeader, num } from "@/components/tools/shared";

type Mode = "volume" | "weight";

export interface KegOption {
  id: string;
  name: string;
  label: string | null;
  capacity: number;
  tareWeight: number;
}

export function KegVolumeTool({ kegs }: { kegs: KegOption[] }) {
  const [mode, setMode] = useState<Mode>("volume");
  const [kegId, setKegId] = useState<string | null>(null);
  const [tare, setTare] = useState("");
  const [density, setDensity] = useState("1000");
  const [input, setInput] = useState("");

  const t = num(tare);
  const g = num(density);
  const x = num(input);

  let result: number | null = null;
  let liquidKg: number | null = null;
  if (t && t > 0 && g && g > 0 && x != null && x >= 0) {
    if (mode === "volume") {
      if (x >= t) {
        result = kegVolumeL(x, t, g);
        liquidKg = (x - t) / 1000;
      }
    } else {
      result = kegTotalWeightG(x, t, g) / 1000;
      liquidKg = (x * g) / 1000;
    }
  }

  return (
    <div className="mx-auto max-w-xl">
      <ToolHeader title="Keg Volume" icon={Beer} />
      <div className="space-y-6">
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: "volume", label: "Find Volume" },
            { value: "weight", label: "Find Total Weight" },
          ]}
        />

        <Field label="Empty Keg Weight (g)" hint="Tare weight from Inventory → Kegs, or enter a custom one">
          {kegs.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {kegs.map((k) => (
                <QuickButton
                  key={k.id}
                  active={kegId === k.id}
                  onClick={() => {
                    setKegId(k.id);
                    setTare(String(k.tareWeight));
                  }}
                >
                  {k.label ? `${k.label}: ${k.capacity} L` : k.name}
                </QuickButton>
              ))}
            </div>
          )}
          <NumberInput
            value={tare}
            onChange={(e) => {
              setKegId(null);
              setTare(e.target.value);
            }}
            placeholder="Or enter custom weight"
          />
        </Field>

        <Field label="Density (g/L)" hint="Water = 1000">
          <NumberInput value={density} onChange={(e) => setDensity(e.target.value)} />
        </Field>

        {mode === "volume" ? (
          <Field label="Total Weight (g)" hint="Keg + liquid total weight in grams">
            <NumberInput value={input} onChange={(e) => setInput(e.target.value)} placeholder="Enter total weight" />
          </Field>
        ) : (
          <Field label="Volume (L)" hint="Desired liquid volume in liters">
            <NumberInput value={input} onChange={(e) => setInput(e.target.value)} placeholder="Enter volume" />
          </Field>
        )}

        <ResultCard
          label={mode === "volume" ? "Volume" : "Total Weight"}
          value={(result ?? 0).toFixed(2)}
          unit={mode === "volume" ? "liters" : "kg"}
        >
          <span className="text-xl font-semibold tabular-nums">{(liquidKg ?? 0).toFixed(2)}</span>
          <span className="opacity-90"> kg liquid</span>
        </ResultCard>

        <p className="text-center text-xs text-muted-foreground">
          {mode === "volume" ? "Volume = (Total − Keg) ÷ Density" : "Total = Keg + Volume × Density"}
        </p>
      </div>
    </div>
  );
}
