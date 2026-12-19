const CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];

export function pickMimeType(isTypeSupported: (type: string) => boolean): string | null {
  return CANDIDATES.find((t) => isTypeSupported(t)) ?? null;
}
