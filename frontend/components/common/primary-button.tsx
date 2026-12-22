import type { ComponentProps } from "react";
import { cn } from "cn";

import { Button, buttonVariants } from "@/components/ui/button";

const PRIMARY =
  "h-10 gap-2 rounded-[6px] bg-action px-4 text-sm font-semibold text-white hover:bg-action-hover "
  + "[&_svg:not([class*='size-'])]:size-[18px]";

/** The app's primary action style, for links as well as buttons. */
export function primaryButtonClass(className?: string) {
  return cn(buttonVariants(), PRIMARY, className);
}

type Props = Omit<ComponentProps<typeof Button>, "variant" | "size" | "className"> & { className?: string };

export function PrimaryButton({ className, ...props }: Props) {
  return <Button {...props} className={cn(PRIMARY, className)} />;
}
