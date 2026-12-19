import { formatElapsed } from "@/lib/format";
import { WAVE_WINDOW_MS, type WaveSample } from "@/lib/recorder/use-recorder";

const scrollMotion = "motion-safe:transition-[left] motion-safe:duration-100 motion-safe:ease-linear";

export function RecordingTimeline({
  elapsedMs,
  samples,
}: {
  elapsedMs: number;
  samples: WaveSample[];
}) {
  // Scroll the scale and microphone peaks together, even after a delayed tick.
  const start = Math.max(0, elapsedMs - WAVE_WINDOW_MS);
  const position = (ms: number) => `${((ms - start) / WAVE_WINDOW_MS) * 100}%`;
  const ticks = [];
  for (let ms = Math.ceil(start / 500) * 500; ms <= start + WAVE_WINDOW_MS; ms += 500) {
    ticks.push(
      <span
        key={ms}
        className={`absolute flex -translate-x-1/2 flex-col items-center gap-0.5 ${scrollMotion}`}
        style={{ left: position(ms) }}
      >
        <span className={ms % 1000 === 0 ? "h-2 w-px bg-foreground/35" : "h-1 w-px bg-border"} />
        {ms % 2000 === 0 && formatElapsed(ms)}
      </span>,
    );
  }
  return (
    <div aria-hidden="true" className="w-full px-4">
      <div className="relative h-16">
        <div className="absolute inset-x-0 top-1/2 h-px bg-foreground/20" />
        {samples.map(({ elapsedMs: time, level }) => (
          <span
            key={time}
            className={`absolute top-1/2 w-[0.6%] max-w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground ${scrollMotion}`}
            style={{ left: position(time), height: `${level * 100}%` }}
          />
        ))}
        <span
          className="absolute -top-0.5 bottom-0 w-0.5 -translate-x-1/2 rounded-full bg-red-500"
          style={{ left: position(elapsedMs) }}
        >
          <span className="absolute left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-inherit" />
        </span>
      </div>
      <div className="relative mt-1 h-6 text-[10px] text-muted-foreground tabular-nums">
        {ticks}
      </div>
    </div>
  );
}
