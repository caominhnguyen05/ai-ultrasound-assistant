import { expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/client";
import { UploadQueue, type QueueStatus } from "@/lib/recorder/upload-queue";
import type { UtteranceOut } from "@/lib/api/types";

const item = (seq: number) => ({ seq, blob: new Blob(["a"]), durationMs: 1000 });
const ok = (seq: number) => ({ id: `u${seq}`, seq }) as unknown as UtteranceOut;
const fail = () => new ApiError("network_error", "Không kết nối được máy chủ.", 0);

function setup(upload: (i: { seq: number }) => Promise<UtteranceOut>) {
  const log: [number, QueueStatus][] = [];
  const delays: number[] = [];
  const queue = new UploadQueue(upload as never, {
    retryDelaysMs: [1000, 2000, 4000],
    sleep: async (ms) => {
      delays.push(ms);
    },
    onChange: (seq, status) => log.push([seq, status]),
  });
  const idle = () => queue.whenIdle();
  return { queue, log, delays, idle };
}

it("uploads strictly in order", async () => {
  const order: string[] = [];
  const { queue, idle } = setup(async (i) => {
    order.push(`start${i.seq}`);
    await Promise.resolve();
    order.push(`end${i.seq}`);
    return ok(i.seq);
  });
  queue.enqueue(item(1));
  queue.enqueue(item(2));
  await idle();
  expect(order).toEqual(["start1", "end1", "start2", "end2"]);
});

it("retries twice then succeeds", async () => {
  let calls = 0;
  const { queue, log, delays, idle } = setup(async (i) => {
    calls += 1;
    if (calls <= 2) throw fail();
    return ok(i.seq);
  });
  queue.enqueue(item(1));
  await idle();
  expect(log.map(([, s]) => s)).toEqual([
    "queued",
    "uploading",
    "retrying",
    "uploading",
    "retrying",
    "uploading",
    "done",
  ]);
  expect(delays).toEqual([1000, 2000]);
});

it("fails after 3 retries and continues with the next item", async () => {
  const upload = vi.fn(async (i: { seq: number }) => {
    if (i.seq === 1) throw fail();
    return ok(i.seq);
  });
  const { queue, log, idle } = setup(upload);
  queue.enqueue(item(1));
  queue.enqueue(item(2));
  await idle();
  expect(upload.mock.calls.filter(([i]) => i.seq === 1)).toHaveLength(4);
  expect(log.filter(([s]) => s === 1).at(-1)).toEqual([1, "failed"]);
  expect(log.filter(([s]) => s === 2).at(-1)).toEqual([2, "done"]);
});

it("retry(seq) re-uploads a failed item with the same seq", async () => {
  let failing = true;
  const upload = vi.fn(async (i: { seq: number }) => {
    if (failing) throw fail();
    return ok(i.seq);
  });
  const { queue, log, idle } = setup(upload);
  queue.enqueue(item(5));
  await idle();
  expect(log.at(-1)).toEqual([5, "failed"]);
  failing = false;
  queue.retry(5);
  await idle();
  expect(log.at(-1)).toEqual([5, "done"]);
  expect(upload.mock.calls.at(-1)?.[0].seq).toBe(5);
});


it.each([400, 404, 413, 415, 422, 429])("does not retry client status %i and keeps the queue moving", async (status) => {
  const upload = vi.fn(async (i: { seq: number }) => {
    if (i.seq === 1) throw new ApiError("refused", "Máy chủ từ chối.", status);
    return ok(i.seq);
  });
  const { queue, log, delays, idle } = setup(upload);
  queue.enqueue(item(1));
  queue.enqueue(item(2));
  await idle();
  expect(upload.mock.calls.map(([entry]) => entry.seq)).toEqual([1, 2]);
  expect(log).toContainEqual([1, "failed"]);
  expect(log.at(-1)).toEqual([2, "done"]);
  expect(delays).toEqual([]);
});

it("retries server errors with the existing delays", async () => {
  const upload = vi.fn().mockRejectedValue(new ApiError("server_error", "Lỗi máy chủ.", 500));
  const { queue, delays, idle } = setup(upload);
  queue.enqueue(item(1));
  await idle();
  expect(upload).toHaveBeenCalledTimes(4);
  expect(delays).toEqual([1000, 2000, 4000]);
});

it("does not retry a 401 (expired session)", async () => {
  let calls = 0;
  const { queue, log, delays, idle } = setup(async () => {
    calls += 1;
    throw new ApiError("unauthenticated", "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", 401);
  });
  queue.enqueue(item(1));
  await idle();
  expect(calls).toBe(1);
  expect(delays).toEqual([]);
  expect(log.at(-1)?.[1]).toBe("failed");
});
