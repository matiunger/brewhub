import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { KegVolumeTool, type KegOption } from "@/components/tools/keg-volume";

export default async function KegVolumePage() {
  await connection();
  const kegs = await prisma.keg.findMany({ where: { tareWeight: { not: null } } });
  const options: KegOption[] = kegs
    .map((k) => ({ id: k.id, name: k.name, label: k.label, capacity: k.capacity, tareWeight: k.tareWeight! }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  return <KegVolumeTool kegs={options} />;
}
