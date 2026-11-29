import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { prisma } from "./prisma";

export function getAllowedOwnerEmail(): string {
  return (process.env.ALLOWED_OWNER_EMAIL ?? "").trim().toLowerCase();
}

export function isAllowedOwnerEmail(email?: string | null): boolean {
  const allowed = getAllowedOwnerEmail();
  if (!allowed || !email) return false;
  return email.trim().toLowerCase() === allowed;
}

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60,
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  callbacks: {
    async signIn({ user }) {
      if (!isAllowedOwnerEmail(user.email)) {
        return false;
      }

      const email = user.email!.trim().toLowerCase();
      await prisma.user.upsert({
        where: { email },
        update: {
          name: user.name ?? undefined,
          image: user.image ?? undefined,
        },
        create: {
          email,
          name: user.name ?? "NEXUS Owner",
          image: user.image ?? null,
          role: "OWNER",
        },
      });
      return true;
    },
    async jwt({ token, user }) {
      if (user?.email) {
        token.email = user.email.trim().toLowerCase();
      }
      return token;
    },
    async session({ session, token }) {
      const email = (token.email as string | undefined)?.toLowerCase();
      if (!isAllowedOwnerEmail(email)) {
        return { ...session, user: undefined };
      }

      const dbUser = await prisma.user.findUnique({
        where: { email },
        select: { id: true, email: true, name: true, image: true, role: true },
      });

      if (dbUser && session.user) {
        session.user.id = dbUser.id;
        session.user.email = dbUser.email;
        session.user.name = dbUser.name;
        session.user.image = dbUser.image;
      }
      return session;
    },
  },
};

export async function getOwnerUser() {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!isAllowedOwnerEmail(email)) {
    return null;
  }
  return prisma.user.findUnique({
    where: { email: email!.trim().toLowerCase() },
  });
}

export async function requireOwnerApi() {
  const user = await getOwnerUser();
  if (!user) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { error: "Unauthorized: Owner session required" },
        { status: 401 }
      ),
    };
  }
  return { user, errorResponse: null };
}
