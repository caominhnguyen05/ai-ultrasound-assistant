import { toast } from "@/components/ui/toast";

export type NoticeType = "success" | "warning" | "error";

const SHOWN_FOR_MS = 4000;

/** Shows the result of an admin action at the bottom of the screen, in place of the previous one.
 *  A success goes away by itself; anything the admin still has to read or act on stays until closed. */
export function notify(type: NoticeType, message: string) {
  toast.close();
  toast.add({ type, title: message, timeout: type === "success" ? SHOWN_FOR_MS : 0 });
}
