"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AudioLines, Mic, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  analyzeBubbles,
  autoThreshold,
  bandSpectrum,
  type BubbleAnalysis,
  type BubbleInterval,
  type SoundEvent,
} from "@/lib/bubble-detector";
import { Field, ResultCard, Segmented, ToolHeader } from "@/components/tools/shared";

type Mode = "auto" | "manual";

/** Manual mode: min time between counted bubbles. */
const COOLDOWN_MS = 300;
/** Auto mode: min time between candidate sound onsets. */
const MIN_ONSET_GAP_MS = 200;
/** Auto mode: a sound ends after this long below the release level, or at most MAX_EVENT_MS. */
const RELEASE_MS = 60;
const MAX_EVENT_MS = 500;

interface OpenEvent {
  start: number;
  peak: number;
  spectrum: number[];
  lastAbove: number;
}

export function BubbleCounterTool() {
  const [mode, setMode] = useState<Mode>("auto");
  const [recording, setRecording] = useState(false);
  const [threshold, setThreshold] = useState(3);
  // Manual mode results
  const [count, setCount] = useState(0);
  const [manualIntervals, setManualIntervals] = useState<number[]>([]);
  // Auto mode results
  const [heard, setHeard] = useState(0);
  const [analysis, setAnalysis] = useState<BubbleAnalysis | null>(null);

  // Live audio state lives in refs so the animation loop doesn't re-render per frame.
  const meterRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const thresholdRef = useRef(threshold);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const frameRef = useRef<number | null>(null);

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
      stream = await navigator.mediaDevices.getUserMedia({
        // Raw signal: echo cancellation / noise suppression / AGC would squash or reshape the bubbles.
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        video: false,
      });
    } catch (err) {
      alert("Microphone access denied: " + (err instanceof Error ? err.message : String(err)));
      return;
    }

    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0; // per-frame spectra, so each sound gets its own signature
    ctx.createMediaStreamSource(stream).connect(analyser);

    streamRef.current = stream;
    ctxRef.current = ctx;
    setCount(0);
    setManualIntervals([]);
    setHeard(0);
    setAnalysis(null);
    setRecording(true);

    const auto = mode === "auto";
    const timeData = new Uint8Array(analyser.fftSize);
    const freqData = new Float32Array(analyser.frequencyBinCount);
    const spectrum = () => {
      analyser.getFloatFrequencyData(freqData);
      return bandSpectrum(freqData, ctx.sampleRate);
    };

    // Manual mode state
    let lastHit = 0;
    let lastBubble: number | null = null;
    // Auto mode state
    let floor: number | null = null;
    let open: OpenEvent | null = null;
    let lastOnset = -Infinity;
    let peakLevel: number | null = null;
    const events: SoundEvent[] = [];

    const tick = () => {
      analyser.getByteTimeDomainData(timeData);
      let sumSq = 0;
      for (let i = 0; i < timeData.length; i++) {
        const s = (timeData[i] - 128) / 128;
        sumSq += s * s;
      }
      const amplitude = Math.min(Math.sqrt(sumSq / timeData.length) * 600, 100);
      if (meterRef.current) meterRef.current.style.width = `${amplitude.toFixed(1)}%`;
      const now = performance.now();

      if (!auto) {
        if (amplitude > thresholdRef.current && now - lastHit > COOLDOWN_MS) {
          lastHit = now;
          const prev = lastBubble;
          lastBubble = now;
          setCount((c) => c + 1);
          if (prev != null) setManualIntervals((xs) => [...xs, (now - prev) / 1000]);
        }
      } else {
        // Noise floor: follows quiet levels quickly, loud ones very slowly; frozen during a sound.
        if (floor == null) floor = amplitude;
        else if (!open) floor += (amplitude - floor) * (amplitude < floor ? 0.1 : 0.002);
        const thr = autoThreshold(floor, peakLevel);
        if (lineRef.current) lineRef.current.style.left = `${Math.min(thr, 100).toFixed(1)}%`;

        if (!open) {
          if (amplitude > thr && now - lastOnset > MIN_ONSET_GAP_MS) {
            lastOnset = now;
            open = { start: now, peak: amplitude, spectrum: spectrum(), lastAbove: now };
          }
        } else {
          if (amplitude > open.peak) {
            open.peak = amplitude;
            open.spectrum = spectrum();
          }
          if (amplitude > thr * 0.7) open.lastAbove = now;
          if (now - open.lastAbove > RELEASE_MS || now - open.start > MAX_EVENT_MS) {
            events.push({ t: open.start, peak: open.peak, spectrum: open.spectrum });
            open = null;
            const result = analyzeBubbles(events);
            peakLevel = result.peakLevel;
            setHeard(events.length);
            setAnalysis(result);
          }
        }
      }
      frameRef.current = requestAnimationFrame(tick);
    };
    tick();
  }

  // Unified view of the results for both modes.
  const intervals: BubbleInterval[] =
    mode === "auto" ? (analysis?.intervals ?? []) : manualIntervals.map((s) => ({ ms: s * 1000, missed: 0 }));
  const bubbles = mode === "auto" ? (analysis?.accepted.length ?? 0) : count;
  const clean = intervals.filter((i) => i.missed === 0).map((i) => i.ms / 1000);
  const avg = clean.length ? clean.reduce((a, b) => a + b, 0) / clean.length : null;
  const last = clean.at(-1) ?? null;
  const recent = intervals.map((iv, idx) => ({ ...iv, n: idx + 1 })).slice(-20).reverse();

  const status = !recording
    ? "Idle"
    : mode === "manual"
      ? "Listening"
      : analysis?.locked
        ? "Locked"
        : "Learning";

  return (
    <div className="mx-auto max-w-xl">
      <ToolHeader title="Bubble Counter" icon={AudioLines} />
      <div className="space-y-6">
        <div className={cn(recording && "pointer-events-none opacity-50")}>
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { value: "auto", label: "Auto" },
              { value: "manual", label: "Manual threshold" },
            ]}
          />
        </div>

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
            <div
              ref={lineRef}
              className="absolute inset-y-0 w-[3px] rounded-sm bg-foreground"
              style={mode === "manual" ? { left: `${threshold}%` } : undefined}
            />
          </div>
        </Field>

        {mode === "manual" ? (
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
        ) : (
          <p className="text-sm text-muted-foreground">
            {!recording && !analysis
              ? "Place the phone next to the airlock. Auto mode adapts to the background noise, finds the sound that repeats at a steady rate and ignores the rest. It locks on after about 8 bubbles."
              : analysis?.locked
                ? `Following a rhythm of ~${(analysis.periodMs! / 1000).toFixed(2)} s. Heard ${heard} sounds, ignored ${analysis.rejected}.`
                : `Looking for a steady rhythm… heard ${heard} sounds so far.`}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Stat label="Status" value={status} />
          <Stat label="Bubbles" value={String(bubbles)} />
          <Stat label="Avg Interval" value={avg != null ? avg.toFixed(2) : "—"} unit="seconds" />
          <Stat label="Last Interval" value={last != null ? last.toFixed(2) : "—"} unit="seconds" />
        </div>

        {avg != null && (
          <ResultCard label="Average Bubble Interval" value={avg.toFixed(2)} unit="seconds between bubbles" />
        )}

        {recent.length > 0 && (
          <Field label="Recent Intervals (last 20)">
            <div className="max-h-44 overflow-y-auto rounded-md bg-muted/50 p-2">
              {recent.map((iv) => (
                <div key={iv.n} className="flex justify-between border-b px-2 py-1.5 text-sm last:border-b-0">
                  <span className="text-xs text-muted-foreground">#{iv.n}</span>
                  {iv.missed === 0 ? (
                    <span className="tabular-nums">{(iv.ms / 1000).toFixed(3)} s</span>
                  ) : (
                    <span className="text-muted-foreground tabular-nums">
                      {(iv.ms / 1000).toFixed(3)} s · {iv.missed} missed, not averaged
                    </span>
                  )}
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
