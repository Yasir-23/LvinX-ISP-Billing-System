import { revalidatePath } from "next/cache";

/**
 * Revalidates Next.js paths safely, ignoring missing static generation store in Vitest.
 */
export function safeRevalidatePaths(
  paths: Array<{ path: string; type?: "page" | "layout" }>
): void {
  for (const entry of paths) {
    try {
      revalidatePath(entry.path, entry.type);
    } catch {
      // No-op outside Next.js request/render context (e.g. Vitest integration tests)
    }
  }
}
