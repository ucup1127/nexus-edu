import { NextRequest, NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/auth";
import { queryCatalog } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  try {
    const sp = req.nextUrl.searchParams;
    const q = sp.get("q") ?? "";
    const kind = sp.get("kind") ?? "ALL";
    const language = sp.get("language") ?? "ALL";
    const category = sp.get("category") ?? "ALL";
    const page = Number(sp.get("page") ?? "1") || 1;
    const limit = Number(sp.get("limit") ?? "24") || 24;

    const result = queryCatalog({ q, kind, language, category, page, limit });

    // Cross-reference URLs on current page with user's ingested Material records
    const urls = result.items.map((item) => item.url);
    const ingestedByUrl = new Map<string, { id: string; status: string }>();

    if (urls.length > 0) {
      try {
        const existing = await prisma.material.findMany({
          where: {
            userId: user.id,
            sourceUrl: { in: urls },
          },
          select: {
            id: true,
            sourceUrl: true,
            status: true,
          },
        });
        for (const mat of existing) {
          if (mat.sourceUrl) {
            ingestedByUrl.set(mat.sourceUrl, { id: mat.id, status: mat.status });
          }
        }
      } catch {
        // Gracefully degrade if DB cross-reference fails
      }
    }

    const enrichedItems = result.items.map((item) => ({
      ...item,
      ingestedMaterial: ingestedByUrl.get(item.url) ?? null,
    }));

    return NextResponse.json({
      ...result,
      items: enrichedItems,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat katalog e-book";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
