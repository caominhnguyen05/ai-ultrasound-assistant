import { ApiError } from "@/lib/api/client";
import type { UtteranceOut } from "@/lib/api/types";

export type QueueStatus = "queued" | "uploading" | "retrying" | "failed" | "done";
export type QueueItem = { seq: number; blob: Blob; durationMs: number };

type Options = {
  retryDelaysMs?: number[];
  sleep?: (ms: number) => Promise<void>;
  onChange?: (seq: number, status: QueueStatus, result?: UtteranceOut, error?: ApiError) => void;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Uploads one recording at a time. Retrying the same `seq` is safe: the server is idempotent. */
export class UploadQueue {
  private pending: QueueItem[] = [];
  private failed = new Map<number, QueueItem>();
  private running: Promise<void> | null = null;
  private delays: number[];
  private sleep: (ms: number) => Promise<void>;

  constructor(
    private upload: (item: QueueItem) => Promise<UtteranceOut>,
    private opts: Options = {},
  ) {
    this.delays = opts.retryDelaysMs ?? [1000, 2000, 4000];
    this.sleep = opts.sleep ?? defaultSleep;
  }

  enqueue(item: QueueItem): void {
    this.pending.push(item);
    this.opts.onChange?.(item.seq, "queued");
    this.pump();
  }

  retry(seq: number): void {
    const item = this.failed.get(seq);
    if (!item) return;
    this.failed.delete(seq);
    this.enqueue(item);
  }

  whenIdle(): Promise<void> {
    return this.running ?? Promise.resolve();
  }

  private pump(): void {
    if (this.running) return;
    this.running = (async () => {
      let item: QueueItem | undefined;
      while ((item = this.pending.shift())) await this.process(item);
      this.running = null;
    })();
  }

  private async process(item: QueueItem): Promise<void> {
    for (let attempt = 0; ; attempt++) {
      this.opts.onChange?.(item.seq, "uploading");
      try {
        const result = await this.upload(item);
        this.opts.onChange?.(item.seq, "done", result);
        return;
      } catch (error) {
        const clientError = error instanceof ApiError && error.status >= 400 && error.status < 500;
        if (clientError || attempt >= this.delays.length) {
          this.failed.set(item.seq, item);
          this.opts.onChange?.(item.seq, "failed", undefined, error as ApiError);
          return;
        }
        this.opts.onChange?.(item.seq, "retrying");
        await this.sleep(this.delays[attempt]);
      }
    }
  }
}
