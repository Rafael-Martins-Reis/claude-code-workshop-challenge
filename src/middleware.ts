import NextAuth from "next-auth";

import { authConfig } from "@/lib/auth/auth.config";

// Edge-safe: only uses authConfig (no Prisma, no bcrypt).
// The `authorized` callback handles redirect logic.
export const { auth: middleware } = NextAuth(authConfig);

export default middleware;

export const config = {
  matcher: ["/contacts/:path*"],
};
