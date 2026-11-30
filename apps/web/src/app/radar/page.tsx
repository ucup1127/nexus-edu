import { redirect } from "next/navigation";
import { RadarClient, type RadarForecast } from "@/components/RadarClient";
import {
  MACRO_REPORT_SKILL_MARKER,
  type GlobalMacroReport,
} from "@/lib/ai-services";
import { getOwnerIdentityFast } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function RadarPage() {
  const user = await getOwnerIdentityFast();
  if (!user) redirect("/login");

  const latestForecast = await prisma.skillForecast.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: { generatedBatchId: true, createdAt: true },
  });

  const allBatchRows = latestForecast
    ? await prisma.skillForecast.findMany({
        where: {
          userId: user.id,
          generatedBatchId: latestForecast.generatedBatchId,
        },
        orderBy: [{ horizon: "asc" }, { confidenceScore: "desc" }],
      })
    : [];

  const macroRow = allBatchRows.find(
    (r) => r.skillName === MACRO_REPORT_SKILL_MARKER
  );
  const forecasts = allBatchRows.filter(
    (r) => r.skillName !== MACRO_REPORT_SKILL_MARKER
  );

  const macroReport = macroRow
    ? (macroRow.signalSources as unknown as GlobalMacroReport)
    : null;

  return (
    <RadarClient
      initialMacroReport={macroReport}
      initialForecasts={forecasts as unknown as RadarForecast[]}
      initialGeneratedAt={
        latestForecast?.createdAt ? latestForecast.createdAt.toISOString() : null
      }
      ownerEmail={user.email}
      ownerName={user.name}
    />
  );
}
