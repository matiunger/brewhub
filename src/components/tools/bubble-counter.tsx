"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AudioLines, Mic, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import { Field, ResultCard, ToolHeader } from "@/components/tools/shared";

const COOLDOWN_MS = 300;

export function BubbleCounterTool() {
  const [recording, setRecording] = useState(false);
  const [threshold, setThreshold] = useState(3);
  const [count, setCount] = useState(0);
  const [intervals, setIntervals] = useState<number[]>([]);

  // Live audio state lives in refs so the animation loop doesn't re-render per frame.
  const meterRef = useRef<HTMLDivElement>(null);
  const thresholdRef = useRef(threshold);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const frameRef = useRef<number | null>(null);
  const lastBubbleRef = useRef<number | null>(null);

  useEffect(() => {
    thresholdRef.current = threshold;
  }, [threshold]);

  const stop = useCallback(() => {
    if (frameRef.current != null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void ctxRef.current?.close();
    ctxRef.current = null;
    if (meterRef.current) meterRef.current.style.width = "0%";
    setRecording(false);
  }, []);

  // Release the microphone when leaving the page.
  useEffect(() => stop, [stop]);

  async function start() {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    } catch (err) {
      alert("Microphone access denied: " + (err instanceof Error ? err.message : String(err)));
      return;
    }

    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    ctx.createMediaStreamSource(stream).connect(analyser);

    streamRef.current = stream;
    ctxRef.current = ctx;
    lastBubbleRef.current = null;
    setCount(0);
    setIntervals([]);
    setRecording(true);

    const data = new Uint8Array(analyser.fftSize);
    let lastHit = 0;

    const tick = () => {
      analyser.getByteTimeDomainData(data);
      let sumSq = 0;
      for (let i = 0; i < data.length; i++) {
        const s = (data[i] - 128) / 128;
        sumSq += s * s;
      }
      const amplitude = Math.min(Math.sqrt(sumSq / data.length) * 600, 100);
      if (meterRef.current) meterRef.current.style.width = `${amplitude.toFixed(1)}%`;

      const now = performance.now();
      if (amplitude > thresholdRef.current && now - lastHit > COOLDOWN_MS) {
        lastHit = now;
        const prev = lastBubbleRef.current;
        lastBubbleRef.current = now;
        setCount((c) => c + 1);
        if (prev != null) setIntervals((xs) => [...xs, (now - prev) / 1000]);
      }
      frameRef.current = requestAnimationFrame(tick);
    };
    tick();
  }

  const avg = intervals.length ? intervals.reduce((a, b) => a + b, 0) / intervals.length : null;
  const last = intervals.at(-1) ?? null;
  const recent = intervals.slice(-20).reverse();

  return (
    <div className="mx-auto max-w-xl">
      <ToolHeader title="Bubble Counter" icon={AudioLines} />
      <div className="space-y-6">
        <button
          type="button"
          onClick={recording ? stop : start}
          className={cn(
            "flex w-full items-center justify-center gap-2 rounded-xl py-5 text-lg font-bold text-white transition-colors",
            recording
              ? "animate-pulse bg-gradient-to-br from-red-500 to-red-600"
              : "bg-gradient-to-br from-amber-600 to-amber-700"
          )}
        >
          {recording ? <Square className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          {recording ? "Stop Listening" : "Start Listening"}
        </button>

        <Field label="Audio Level">
          <div className="relative h-6 overflow-hidden rounded-md bg-muted">
            <div ref={meterRef} className="h-full w-0 rounded-md bg-gradient-to-r from-emerald-400 via-amber-500 to-red-500" />
            <div className="absolute inset-y-0 w-[3px] rounded-sm bg-foreground" style={{ left: `${threshold}%` }} />
          </div>
        </Field>

        <Field label={`Detection Threshold: ${threshold}%`}>
          <input
            type="range"
            min={1}
            max={80}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="w-full cursor-pointer accent-amber-600"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Stat label="Status" value={recording ? "Listening" : "Idle"} />
          <Stat label="Bubbles" value={String(count)} />
          <Stat label="Avg Interval" value={avg != null ? avg.toFixed(2) : "—"} unit="seconds" />
          <Stat label="Last Interval" value={last != null ? last.toFixed(2) : "—"} unit="seconds" />
        </div>

        {avg != null && (
          <ResultCard label="Average Bubble Interval" value={avg.toFixed(2)} unit="seconds between bubbles" />
        )}

        {recent.length > 0 && (
          <Field label="Recent Intervals (last 20)">
            <div className="max-h-44 overflow-y-auto rounded-md bg-muted/50 p-2">
              {recent.map((iv, i) => (
                <div key={intervals.length - i} className="flex justify-between border-b px-2 py-1.5 text-sm last:border-b-0">
                  <span className="text-xs text-muted-foreground">#{intervals.length - i}</span>
                  <span className="tabular-nums">{iv.toFixed(3)} s</span>
                </div>
              ))}
            </div>
          </Field>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="rounded-lg bg-amber-50 p-3 text-center dark:bg-amber-950/30">
      <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">{label}</div>
      <div className="text-2xl font-bold tabular-nums">{value}</div>
      {unit && <div className="text-xs text-amber-800 dark:text-amber-300">{unit}</div>}
    </div>
  );
}
