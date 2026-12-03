import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import type { Viewer } from "@/lib/permissions";

/**
 * The signed-in member for this request, or null for a visitor.
 * Reading it makes a page dynamic, so cached pages show account state from the client instead.
 * A failed lookup is treated as signed out: reading stays available and every write is refused.
 */
export async function getViewer(requestHeaders?: Headers): Promise<Viewer | null> {
  try {
    const session = await auth.api.getSession({ headers: requestHeaders ?? (await headers()) });

    if (!session) {
      return null;
    }

    return {
      id: session.user.id,
      name: session.user.name,
      role: session.user.role === "admin" ? "admin" : "member",
    };
  } catch (error) {
    console.error("Could not read the session:", error);

    return null;
  }
}
