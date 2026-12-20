import { Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

export function RecordingPlayer({ src, seq }: { src: string; seq: number }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [failure, setFailure] = useState<"blocked" | "unavailable" | null>(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    let current = true;
    void audio.play()?.catch((error: unknown) => {
      if (current) setFailure(error instanceof DOMException && error.name === "NotAllowedError"
        ? "blocked" : "unavailable");
    });
    return () => {
      current = false;
      audio.pause();
    };
  }, [src]);

  function retry() {
    const audio = audioRef.current;
    if (!audio) return;
    if (failure === "unavailable") audio.load();
    void audio.play()?.catch(() => setFailure("unavailable"));
  }

  return (
    <div className="grid gap-1">
      <audio
        ref={audioRef}
        src={src}
        controls
        aria-label={`Bản ghi âm lượt #${seq}`}
        className="h-10 w-full min-w-0"
        onPlaying={() => setFailure(null)}
        onError={() => setFailure("unavailable")}
      />
      {failure && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="status" className="text-sm text-muted-foreground">
            {failure === "blocked" ? "Chọn Phát ghi âm để nghe." : "Không phát được bản ghi âm."}
          </p>
          <Button variant="outline" size="sm" onClick={retry}>
            <Play aria-hidden /> {failure === "blocked" ? "Phát ghi âm" : "Thử phát lại"}
          </Button>
        </div>
      )}
    </div>
  );
}
