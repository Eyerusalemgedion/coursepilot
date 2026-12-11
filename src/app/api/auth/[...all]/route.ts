import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/server/auth";

// Exposes Better Auth's endpoints under /api/auth/*.
export const { GET, POST } = toNextJsHandler(auth);
