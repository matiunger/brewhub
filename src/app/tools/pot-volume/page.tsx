import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { PotVolumeTool } from "@/components/tools/pot-volume";

export default async function PotVolumePage() {
  await connection();
  const equipment = await prisma.equipment.findMany({
    select: { boilPotDiameter: true, spargeWaterPotDiameter: true },
  });
  const diameters = [
    ...new Set(
      equipment
        .flatMap((e) => [e.boilPotDiameter, e.spargeWaterPotDiameter])
        .filter((d): d is number => d != null && d > 0)
    ),
  ].sort((a, b) => a - b);

  return <PotVolumeTool diameters={diameters} />;
}
