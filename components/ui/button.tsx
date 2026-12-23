import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
import { clsx } from "clsx";
const variants = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl px-4 min-h-11 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:size-4",
  {
    variants: {
      variant: {
        default: "bg-[var(--brand)] text-white hover:bg-violet-800",
        outline: "bg-white border border-slate-200 hover:bg-violet-50",
        ghost: "hover:bg-violet-50 hover:text-violet-800",
      },
      size: {
        normal: "",
        icon: "size-11 p-0",
        small: "min-h-9 px-3 text-[13px]",
      },
    },
    defaultVariants: { variant: "default", size: "normal" },
  },
);
export function Button({
  asChild,
  variant,
  size,
  className,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof variants> & { asChild?: boolean }) {
  const Tag = asChild ? Slot : "button";
  return (
    <Tag
      className={twMerge(clsx(variants({ variant, size }), className))}
      {...props}
    />
  );
}
