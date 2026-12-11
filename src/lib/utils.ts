import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// Joins class names and resolves Tailwind conflicts, so the last utility wins:
// cn("px-2", condition && "px-4") === "px-4". shadcn/ui components import this.
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
