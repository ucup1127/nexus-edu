import { getToken } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";

export async function middleware(req: NextRequest) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  const email = typeof token?.email === "string" ? token.email.trim().toLowerCase() : "";
  const allowed = (process.env.ALLOWED_OWNER_EMAIL ?? "").trim().toLowerCase();

  if (!token || !allowed || email !== allowed) {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("error", token ? "AccessDenied" : "AuthRequired");
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/learn/:path*",
    "/tasks/:path*",
    "/radar/:path*",
    "/ingest/:path*",
  ],
};
