"use client";

import { useState } from "react";
import { Cylinder } from "lucide-react";
import { NumberInput } from "@/components/ui/number-input";
import { cylinderHeightCm, cylinderVolumeL } from "@/lib/calculations";
import { Field, QuickButton, ResultCard, Segmented, ToolHeader, num } from "@/components/tools/shared";

type Mode = "volume" | "height";

export function PotVolumeTool({ diameters }: { diameters: number[] }) {
  const [mode, setMode] = useState<Mode>("volume");
  const [diameter, setDiameter] = useState("");
  const [height, setHeight] = useState("");
  const [volume, setVolume] = useState("");

  const d = num(diameter);
  const h = num(height);
  const v = num(volume);

  let result: number | null = null;
  if (d && d > 0) {
    if (mode === "volume" && h && h > 0) result = cylinderVolumeL(d, h);
    if (mode === "height" && v && v > 0) result = cylinderHeightCm(d, v);
  }

  return (
    <div className="mx-auto max-w-xl">
      <ToolHeader title="Pot Volume" icon={Cylinder} />
      <div className="space-y-6">
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: "volume", label: "Find Volume" },
            { value: "height", label: "Find Height" },
          ]}
        />

        <Field label="Diameter (cm)" hint="Internal diameter of the pot">
          {diameters.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {diameters.map((dia) => (
                <QuickButton key={dia} active={d === dia} onClick={() => setDiameter(String(dia))}>
                  {dia} cm
                </QuickButton>
              ))}
            </div>
          )}
          <NumberInput value={diameter} onChange={(e) => setDiameter(e.target.value)} placeholder="Or enter custom diameter" />
        </Field>

        {mode === "volume" ? (
          <Field label="Height (cm)" hint="Height of the liquid column">
            <NumberInput value={height} onChange={(e) => setHeight(e.target.value)} placeholder="Enter height in cm" />
          </Field>
        ) : (
          <Field label="Volume (L)" hint="Desired liquid volume">
            <NumberInput value={volume} onChange={(e) => setVolume(e.target.value)} placeholder="Enter volume in liters" />
          </Field>
        )}

        <ResultCard
          label={mode === "volume" ? "Volume" : "Height"}
          value={(result ?? 0).toFixed(2)}
          unit={mode === "volume" ? "liters" : "cm"}
        />

        <p className="text-center text-xs text-muted-foreground">
          {mode === "volume" ? "V = π × (d/2)² × h ÷ 1000" : "h = (V × 1000) ÷ (π × (d/2)²)"}
        </p>
      </div>
    </div>
  );
}
