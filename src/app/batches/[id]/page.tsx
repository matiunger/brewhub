import { redirect, notFound } from "next/navigation";
import { type Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { Pencil, Copy } from "lucide-react";
import { DeleteBatchDialog } from "./delete-dialog";
import { BatchActions } from "./batch-actions";
import { BatchForm } from "./batch-form";
import { BeerSections } from "./beer-sections";
import { ExportBeerJsonButton } from "@/components/export-beerjson-button";
import { Button } from "@/components/ui/button";
import { SaveStatus } from "@/components/save-status";

interface BatchPageProps {
  params: Promise<{ id: string }>;
}

async function updateBatch(id: string, formData: FormData) {
  "use server";

  const brewDateValue = formData.get("brewDate") as string;
  const equipmentId = formData.get("equipmentId") as string || null;

  // Copy equipment values from inventory only when the equipment changes (or no snapshot exists yet).
  // Otherwise keep the batch's own values, which may have been edited for this batch.
  const current = await prisma.batch.findUnique({
    where: { id },
    select: { equipmentId: true, equipmentFermenterLossL: true },
  });
  const equipmentChanged = current?.equipmentId !== equipmentId || current?.equipmentFermenterLossL == null;
  const equipmentSnapshot: Record<string, unknown> = {};
  if (equipmentId && equipmentChanged) {
    const eq = await prisma.equipment.findUnique({ where: { id: equipmentId } });
    if (eq) {
      equipmentSnapshot.equipmentName = eq.name;
      equipmentSnapshot.equipmentBrewhouseEff = eq.brewhouseEfficiency;
      equipmentSnapshot.equipmentMashEff = eq.mashEfficiency;
      equipmentSnapshot.equipmentMashTunVolumeL = eq.mashTunVolumeL;
      equipmentSnapshot.equipmentMashTunDeadSpaceL = eq.mashTunDeadSpaceL;
      equipmentSnapshot.equipmentMashTunLossL = eq.mashTunLossL;
      equipmentSnapshot.equipmentBoilPotVolumeL = eq.boilPotVolumeL;
      equipmentSnapshot.equipmentBoilEvapRateLH = eq.boilEvaporationRateLH;
      equipmentSnapshot.equipmentHeatEvapRateLH = eq.heatingEvaporationRateLH;
      equipmentSnapshot.equipmentGrainAbsLKg = eq.grainAbsorptionLKg;
      equipmentSnapshot.equipmentFermenterVolumeL = eq.fermenterVolumeL;
      equipmentSnapshot.equipmentFermenterWeightKg = eq.fermenterWeightKg;
      equipmentSnapshot.equipmentFermenterLossL = eq.fermenterLossL;
      equipmentSnapshot.equipmentTrubLossL = eq.trubLossL;
      equipmentSnapshot.equipmentSystemLossPct = eq.systemLossPercent;
      equipmentSnapshot.equipmentTempContractionPct = eq.tempContractionPercent;
      equipmentSnapshot.equipmentBoilPotDiameter = eq.boilPotDiameter;
      equipmentSnapshot.equipmentSpargeWaterPotDiameter = eq.spargeWaterPotDiameter;
    }
  }

  await prisma.batch.update({
    where: { id },
    data: {
      name: formData.get("name") as string,
      brewDate: brewDateValue ? new Date(brewDateValue) : null,
      style: formData.get("style") as string || null,
      draft: formData.get("draft") === "on",
      equipment: equipmentId ? { connect: { id: equipmentId } } : { disconnect: true },
      ...equipmentSnapshot,
    },
  });
}

async function updateBatchEquipmentSnapshot(
  id: string,
  data: {
    equipmentName: string | null;
    equipmentBrewhouseEff: number | null;
    equipmentMashEff: number | null;
    equipmentMashTunVolumeL: number | null;
    equipmentMashTunDeadSpaceL: number | null;
    equipmentMashTunLossL: number | null;
    equipmentBoilPotVolumeL: number | null;
    equipmentBoilEvapRateLH: number | null;
    equipmentHeatEvapRateLH: number | null;
    equipmentGrainAbsLKg: number | null;
    equipmentFermenterVolumeL: number | null;
    equipmentFermenterWeightKg: number | null;
    equipmentFermenterLossL: number | null;
    equipmentTrubLossL: number | null;
    equipmentSystemLossPct: number | null;
    equipmentTempContractionPct: number | null;
    equipmentBoilPotDiameter: number | null;
    equipmentSpargeWaterPotDiameter: number | null;
  }
) {
  "use server";
  await prisma.batch.update({ where: { id }, data });
}

async function updateNotes(id: string, notes: string) {
  "use server";
  
  await prisma.batch.update({
    where: { id },
    data: {
      notes: notes || null,
    },
  });
}

async function updateTargetStats(
  id: string,
  data: { targetOg: number | null; targetFg: number | null; targetIbu: number | null; targetSrm: number | null; targetFermentarL: number | null }
) {
  "use server";
  await prisma.batch.update({ where: { id }, data });
}

async function updateBoilTimes(
  id: string,
  data: { heatUpTimeMin: number | null; boilTimeMin: number | null; whirpoolTimeMin: number | null }
) {
  "use server";
  await prisma.batch.update({ where: { id }, data });
}

async function updateMashParams(
  id: string,
  data: { grainTempC: number | null; targetPh: number | null; spargeTargetPh: number | null }
) {
  "use server";
  await prisma.batch.update({ where: { id }, data });
}

async function updateMashSettings(
  id: string,
  data: { mashMode: string; mashRatioLKg: number; mashInfuseTempC: number; decoctionBoilTempC: number; mashCoolingRateCH: number }
) {
  "use server";
  await prisma.batch.update({ where: { id }, data });
}

async function updateBatchGrain(batchGrainId: string, data: { grams: number; colorL: number | null; maxYield: number | null; brand: string | null; mashAddition: string }) {
  "use server";
  await prisma.batchGrain.update({ where: { id: batchGrainId }, data });
}

async function deleteBatchGrain(batchGrainId: string) {
  "use server";
  await prisma.batchGrain.delete({ where: { id: batchGrainId } });
}

async function updateBatchHop(batchHopId: string, data: { grams: number; use: string; additionTime: number | null; alphaAcid: number }) {
  "use server";
  await prisma.batchHop.update({
    where: { id: batchHopId },
    data: {
      grams: data.grams,
      use: data.use,
      alphaAcid: data.alphaAcid,
      additionTime: data.additionTime ?? undefined,
    },
  });
}

async function deleteBatchHop(batchHopId: string) {
  "use server";
  await prisma.batchHop.delete({ where: { id: batchHopId } });
}

async function updateBatchYeast(
  batchYeastId: string,
  data: { quantityAmount?: number | null; quantityUnits?: string | null; temp?: number | null; attenuation?: number | null; pitchRate?: number | null; starterNotes?: string | null }
) {
  "use server";
  await prisma.batchYeast.update({ where: { id: batchYeastId }, data });
}

async function deleteBatchYeast(batchYeastId: string) {
  "use server";
  await prisma.batchYeast.delete({ where: { id: batchYeastId } });
}

async function updateBatchWaterProfiles(
  id: string,
  data: { sourceWaterProfileId: string | null; targetWaterProfileId: string | null }
) {
  "use server";

  const updateData: Prisma.BatchUpdateInput = {};

  if (data.sourceWaterProfileId) {
    const profile = await prisma.waterProfile.findUnique({ where: { id: data.sourceWaterProfileId } });
    if (profile) {
      updateData.sourceWaterProfile = { connect: { id: data.sourceWaterProfileId } };
      updateData.sourceCaPpm = profile.caPpm;
      updateData.sourceMgPpm = profile.mgPpm;
      updateData.sourceNaPpm = profile.naPpm;
      updateData.sourceClPpm = profile.clPpm;
      updateData.sourceSo4Ppm = profile.so4Ppm;
      updateData.sourceZnPpm = profile.znPpm;
      updateData.sourceHco3Ppm = profile.hco3Ppm;
      updateData.sourceWaterPh = profile.pH;
    }
  } else {
    updateData.sourceWaterProfile = { disconnect: true };
    updateData.sourceCaPpm = null;
    updateData.sourceMgPpm = null;
    updateData.sourceNaPpm = null;
    updateData.sourceClPpm = null;
    updateData.sourceSo4Ppm = null;
    updateData.sourceZnPpm = null;
    updateData.sourceHco3Ppm = null;
    updateData.sourceWaterPh = null;
  }

  if (data.targetWaterProfileId) {
    const profile = await prisma.waterProfile.findUnique({ where: { id: data.targetWaterProfileId } });
    if (profile) {
      updateData.targetWaterProfile = { connect: { id: data.targetWaterProfileId } };
      updateData.targetCaPpm = profile.caPpm;
      updateData.targetMgPpm = profile.mgPpm;
      updateData.targetNaPpm = profile.naPpm;
      updateData.targetClPpm = profile.clPpm;
      updateData.targetSo4Ppm = profile.so4Ppm;
      updateData.targetZnPpm = profile.znPpm;
      updateData.targetHco3Ppm = profile.hco3Ppm;
      updateData.targetWaterPh = profile.pH;
    }
  } else {
    updateData.targetWaterProfile = { disconnect: true };
    updateData.targetCaPpm = null;
    updateData.targetMgPpm = null;
    updateData.targetNaPpm = null;
    updateData.targetClPpm = null;
    updateData.targetSo4Ppm = null;
    updateData.targetZnPpm = null;
    updateData.targetHco3Ppm = null;
    updateData.targetWaterPh = null;
  }

  await prisma.batch.update({ where: { id }, data: updateData });
}

type WaterSnapshotData = { caPpm: number; mgPpm: number; naPpm: number; clPpm: number; so4Ppm: number; znPpm: number | null; hco3Ppm: number | null; pH: number | null };

function buildWaterSnapshotFields(type: "source" | "target", data: WaterSnapshotData) {
  return type === "source" ? {
    sourceCaPpm: data.caPpm, sourceMgPpm: data.mgPpm, sourceNaPpm: data.naPpm,
    sourceClPpm: data.clPpm, sourceSo4Ppm: data.so4Ppm, sourceZnPpm: data.znPpm,
    sourceHco3Ppm: data.hco3Ppm, sourceWaterPh: data.pH,
  } : {
    targetCaPpm: data.caPpm, targetMgPpm: data.mgPpm, targetNaPpm: data.naPpm,
    targetClPpm: data.clPpm, targetSo4Ppm: data.so4Ppm, targetZnPpm: data.znPpm,
    targetHco3Ppm: data.hco3Ppm, targetWaterPh: data.pH,
  };
}

async function updateBatchWaterSnapshot(id: string, type: "source" | "target", data: WaterSnapshotData) {
  "use server";
  await prisma.batch.update({ where: { id }, data: buildWaterSnapshotFields(type, data) });
}

async function updateSaltAdditions(
  id: string,
  data: { saltChalkGL: number | null; saltBakingSodaGL: number | null; saltGypsumGL: number | null; saltCaCl2GL: number | null; saltEpsomGL: number | null; saltNaClGL: number | null }
) {
  "use server";
  await prisma.batch.update({ where: { id }, data });
}

async function updateAcidAddition(
  id: string,
  data: { mashAcidType: string; mashAcidDose: number | null }
) {
  "use server";
  await prisma.batch.update({ where: { id }, data });
}

async function updateWaterTds(
  id: string,
  data: { sourceWaterTds: number | null; finalWaterTds: number | null }
) {
  "use server";
  await prisma.batch.update({ where: { id }, data });
}

async function createMashStep(
  batchId: string,
  data: {
    name: string;
    type: string;
    stepTemperatureC: number;
    stepTimeMin: number;
    amountL?: number | null;
    rampTimeMin?: number | null;
    endTemperatureC?: number | null;
    description?: string | null;
    infuseTemperatureC?: number | null;
    decoctionBoilMin?: number | null;
    sortOrder?: number;
  }
) {
  "use server";
  const step = await prisma.mashStep.create({
    data: {
      batchId,
      name: data.name,
      type: data.type,
      stepTemperatureC: data.stepTemperatureC,
      stepTimeMin: data.stepTimeMin,
      amountL: data.amountL ?? null,
      rampTimeMin: data.rampTimeMin ?? null,
      endTemperatureC: data.endTemperatureC ?? null,
      description: data.description ?? null,
      infuseTemperatureC: data.infuseTemperatureC ?? null,
      decoctionBoilMin: data.decoctionBoilMin ?? null,
      sortOrder: data.sortOrder ?? 0,
    },
  });
  return step;
}

async function updateMashStep(
  id: string,
  data: {
    name: string;
    type: string;
    stepTemperatureC: number;
    stepTimeMin: number;
    amountL?: number | null;
    rampTimeMin?: number | null;
    endTemperatureC?: number | null;
    description?: string | null;
    infuseTemperatureC?: number | null;
    decoctionBoilMin?: number | null;
    sortOrder?: number;
  }
) {
  "use server";
  await prisma.mashStep.update({
    where: { id },
    data: {
      name: data.name,
      type: data.type,
      stepTemperatureC: data.stepTemperatureC,
      stepTimeMin: data.stepTimeMin,
      amountL: data.amountL ?? null,
      rampTimeMin: data.rampTimeMin ?? null,
      endTemperatureC: data.endTemperatureC ?? null,
      description: data.description ?? null,
      infuseTemperatureC: data.infuseTemperatureC ?? null,
      decoctionBoilMin: data.decoctionBoilMin ?? null,
      sortOrder: data.sortOrder ?? 0,
    },
  });
}

async function deleteMashStep(id: string) {
  "use server";
  await prisma.mashStep.delete({ where: { id } });
}

async function updateBrewdayData(id: string, data: string) {
  "use server";
  await prisma.batch.update({ where: { id }, data: { brewdayData: data } });
}

async function deleteTasting(tastingId: string) {
  "use server";
  await prisma.tasting.delete({ where: { id: tastingId } });
}

async function importTasting(batchId: string, stateJson: string) {
  "use server";
  const { getTotalScore } = await import("@/lib/evaluation-score-utils");
  const state = JSON.parse(stateJson);
  const date = state.header?.date ? new Date(state.header.date) : new Date();
  const servingType = state.header?.presentation?.toLowerCase() ?? "bottle";
  const totalScore = getTotalScore(state);
  await prisma.tasting.create({
    data: { batchId, date, servingType, data: stateJson, totalScore },
  });
}

async function deleteBatch(id: string) {
  "use server";

  await prisma.batch.delete({
    where: { id },
  });

  redirect("/");
}

async function copyBatch(id: string) {
  "use server";

  const src = await prisma.batch.findUnique({
    where: { id },
    include: {
      grains: true,
      hops: true,
      yeasts: true,
      mashSteps: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!src) throw new Error("Batch not found");

  const copy = await prisma.$transaction(async (tx) => {
    const copy = await tx.batch.create({
      data: {
        name: `Copy of ${src.name}`,
        type: src.type,
        style: src.style,
        notes: src.notes,
        draft: true,
        brewDate: null,
        brewdayData: null,
        // Target stats
        targetFermentarL: src.targetFermentarL,
        targetOg: src.targetOg,
        targetFg: src.targetFg,
        targetIbu: src.targetIbu,
        targetSrm: src.targetSrm,
        // Equipment
        equipmentId: src.equipmentId,
        equipmentName: src.equipmentName,
        equipmentBrewhouseEff: src.equipmentBrewhouseEff,
        equipmentMashEff: src.equipmentMashEff,
        equipmentMashTunVolumeL: src.equipmentMashTunVolumeL,
        equipmentMashTunDeadSpaceL: src.equipmentMashTunDeadSpaceL,
        equipmentMashTunLossL: src.equipmentMashTunLossL,
        equipmentBoilPotVolumeL: src.equipmentBoilPotVolumeL,
        equipmentBoilEvapRateLH: src.equipmentBoilEvapRateLH,
        equipmentHeatEvapRateLH: src.equipmentHeatEvapRateLH,
        equipmentGrainAbsLKg: src.equipmentGrainAbsLKg,
        equipmentFermenterVolumeL: src.equipmentFermenterVolumeL,
        equipmentFermenterWeightKg: src.equipmentFermenterWeightKg,
        equipmentFermenterLossL: src.equipmentFermenterLossL,
        equipmentTrubLossL: src.equipmentTrubLossL,
        equipmentSystemLossPct: src.equipmentSystemLossPct,
        equipmentTempContractionPct: src.equipmentTempContractionPct,
        equipmentBoilPotDiameter: src.equipmentBoilPotDiameter,
        equipmentSpargeWaterPotDiameter: src.equipmentSpargeWaterPotDiameter,
        // Mash
        grainTempC: src.grainTempC,
        targetPh: src.targetPh,
        spargeTargetPh: src.spargeTargetPh,
        mashMode: src.mashMode,
        mashRatioLKg: src.mashRatioLKg,
        mashInfuseTempC: src.mashInfuseTempC,
        decoctionBoilTempC: src.decoctionBoilTempC,
        mashCoolingRateCH: src.mashCoolingRateCH,
        mashAcidType: src.mashAcidType,
        mashAcidDose: src.mashAcidDose,
        // Boil times
        heatUpTimeMin: src.heatUpTimeMin,
        boilTimeMin: src.boilTimeMin,
        whirpoolTimeMin: src.whirpoolTimeMin,
        // Salts
        saltChalkGL: src.saltChalkGL,
        saltBakingSodaGL: src.saltBakingSodaGL,
        saltGypsumGL: src.saltGypsumGL,
        saltCaCl2GL: src.saltCaCl2GL,
        saltEpsomGL: src.saltEpsomGL,
        saltNaClGL: src.saltNaClGL,
        // Water profiles + snapshots
        sourceWaterProfileId: src.sourceWaterProfileId,
        targetWaterProfileId: src.targetWaterProfileId,
        sourceCaPpm: src.sourceCaPpm,
        sourceMgPpm: src.sourceMgPpm,
        sourceNaPpm: src.sourceNaPpm,
        sourceClPpm: src.sourceClPpm,
        sourceSo4Ppm: src.sourceSo4Ppm,
        sourceZnPpm: src.sourceZnPpm,
        sourceHco3Ppm: src.sourceHco3Ppm,
        sourceWaterPh: src.sourceWaterPh,
        targetCaPpm: src.targetCaPpm,
        targetMgPpm: src.targetMgPpm,
        targetNaPpm: src.targetNaPpm,
        targetClPpm: src.targetClPpm,
        targetSo4Ppm: src.targetSo4Ppm,
        targetZnPpm: src.targetZnPpm,
        targetHco3Ppm: src.targetHco3Ppm,
        targetWaterPh: src.targetWaterPh,
      },
    });

    await tx.batchGrain.createMany({
      data: src.grains.map((g) => ({
        batchId: copy.id, grainId: g.grainId, grams: g.grams,
        mashAddition: g.mashAddition, name: g.name, brand: g.brand,
        colorL: g.colorL, maxYield: g.maxYield, grainGroup: g.grainGroup,
      })),
    });

    await tx.batchHop.createMany({
      data: src.hops.map((h) => ({
        batchId: copy.id, hopId: h.hopId, grams: h.grams,
        additionTime: h.additionTime, use: h.use, name: h.name, alphaAcid: h.alphaAcid,
      })),
    });

    await tx.batchYeast.createMany({
      data: src.yeasts.map((y) => ({
        batchId: copy.id, yeastId: y.yeastId, quantity: y.quantity,
        quantityAmount: y.quantityAmount, quantityUnits: y.quantityUnits,
        temp: y.temp, pitchRate: y.pitchRate, starterNotes: y.starterNotes,
        name: y.name, brand: y.brand, attenuation: y.attenuation,
      })),
    });

    await tx.mashStep.createMany({
      data: src.mashSteps.map((s) => ({
        batchId: copy.id, name: s.name, type: s.type,
        stepTemperatureC: s.stepTemperatureC, stepTimeMin: s.stepTimeMin,
        amountL: s.amountL, rampTimeMin: s.rampTimeMin, endTemperatureC: s.endTemperatureC,
        description: s.description, infuseTemperatureC: s.infuseTemperatureC,
        decoctionBoilMin: s.decoctionBoilMin, sortOrder: s.sortOrder,
      })),
    });

    return copy;
  });

  redirect(`/batches/${copy.id}`);
}

async function addBatchGrain(batchId: string, data: { grainId: string; grams: number; mashAddition: string }) {
  "use server";
  const grain = await prisma.grain.findUnique({ where: { id: data.grainId } });
  if (!grain) throw new Error("Grain not found");
  return prisma.batchGrain.create({
    data: {
      batchId,
      grainId: data.grainId,
      grams: data.grams,
      mashAddition: data.mashAddition,
      name: grain.name,
      brand: grain.brand,
      colorL: grain.colorL,
      maxYield: grain.maxYield,
      grainGroup: grain.grainGroup,
    },
    include: { grain: true },
  });
}

async function addBatchHop(batchId: string, data: { hopId: string; grams: number; use: string; additionTime: number }) {
  "use server";
  const hop = await prisma.hop.findUnique({ where: { id: data.hopId } });
  if (!hop) throw new Error("Hop not found");
  return prisma.batchHop.create({
    data: {
      batchId,
      hopId: data.hopId,
      grams: data.grams,
      use: data.use,
      additionTime: data.additionTime,
      name: hop.name,
      alphaAcid: hop.alphaAcid,
    },
    include: { hop: true },
  });
}

async function addBatchYeast(batchId: string, data: { yeastId: string; quantityAmount: number; quantityUnits: string; temp: number | null }) {
  "use server";
  const yeast = await prisma.yeast.findUnique({ where: { id: data.yeastId } });
  if (!yeast) throw new Error("Yeast not found");
  return prisma.batchYeast.create({
    data: {
      batchId,
      yeastId: data.yeastId,
      quantity: "",
      quantityAmount: data.quantityAmount,
      quantityUnits: data.quantityUnits,
      temp: data.temp,
      name: yeast.name,
      brand: yeast.brand,
      attenuation: yeast.attenuation,
    },
    include: { yeast: true },
  });
}

export default async function BatchPage({ params }: BatchPageProps) {
  const { id } = await params;

  const allEquipment = await prisma.equipment.findMany({ orderBy: { name: "asc" } });
  const allWaterProfiles = await prisma.waterProfile.findMany({ orderBy: { name: "asc" } });
  const allGrains = await prisma.grain.findMany({ orderBy: { name: "asc" } });
  const allHops = await prisma.hop.findMany({ orderBy: { name: "asc" } });
  const allYeasts = await prisma.yeast.findMany({ orderBy: { name: "asc" } });
  const allKegs = await prisma.keg.findMany({ orderBy: { name: "asc" } });

  const batch = await prisma.batch.findUnique({
    where: { id },
    include: {
      equipment: true,
      sourceWaterProfile: true,
      targetWaterProfile: true,
      grains: {
        include: { grain: true },
      },
      hops: {
        include: { hop: true },
      },
      yeasts: {
        include: { yeast: true },
      },
      mashSteps: {
        orderBy: { sortOrder: "asc" },
      },
    },
  });

  const tastings = await prisma.tasting.findMany({
    where: { batchId: id },
    orderBy: { date: "desc" },
    select: { id: true, date: true, servingType: true, totalScore: true },
  });

  if (!batch) {
    notFound();
  }

  const updateWithId = updateBatch.bind(null, id);
  const updateNotesWithId = updateNotes.bind(null, id);
  const updateTargetStatsWithId = updateTargetStats.bind(null, id);
  const deleteWithId = deleteBatch.bind(null, id);
  const copyWithId = copyBatch.bind(null, id);
  const updateGrainWithId = updateBatchGrain;
  const deleteGrainWithId = deleteBatchGrain;
  const updateHopWithId = updateBatchHop;
  const deleteHopWithId = deleteBatchHop;
  const updateYeastWithId = updateBatchYeast;
  const deleteYeastWithId = deleteBatchYeast;
  const addGrainWithId = addBatchGrain.bind(null, id);
  const addHopWithId = addBatchHop.bind(null, id);
  const addYeastWithId = addBatchYeast.bind(null, id);
  const updateBatchWaterWithId = updateBatchWaterProfiles.bind(null, id);
  const updateBatchWaterSnapshotWithId = updateBatchWaterSnapshot.bind(null, id);
  const updateSaltAdditionsWithId = updateSaltAdditions.bind(null, id);
  const updateAcidAdditionWithId = updateAcidAddition.bind(null, id);
  const updateWaterTdsWithId = updateWaterTds.bind(null, id);
  const updateBoilTimesWithId = updateBoilTimes.bind(null, id);
  const updateMashParamsWithId = updateMashParams.bind(null, id);
  const updateMashSettingsWithId = updateMashSettings.bind(null, id);
  const createMashStepWithId = createMashStep.bind(null, id);
  const updateBrewdayDataWithId = updateBrewdayData.bind(null, id);
  const updateEquipmentSnapshotWithId = updateBatchEquipmentSnapshot.bind(null, id);
  const deleteTastingWithId = deleteTasting;
  const importTastingWithId = importTasting.bind(null, id);

  const equipmentSnapshot = batch.equipmentFermenterLossL != null ? {
    name: batch.equipmentName,
    brewhouseEff: batch.equipmentBrewhouseEff,
    mashEff: batch.equipmentMashEff,
    mashTunVolumeL: batch.equipmentMashTunVolumeL,
    mashTunDeadSpaceL: batch.equipmentMashTunDeadSpaceL,
    mashTunLossL: batch.equipmentMashTunLossL,
    boilPotVolumeL: batch.equipmentBoilPotVolumeL,
    boilEvapRateLH: batch.equipmentBoilEvapRateLH,
    heatEvapRateLH: batch.equipmentHeatEvapRateLH,
    grainAbsLKg: batch.equipmentGrainAbsLKg,
    fermenterVolumeL: batch.equipmentFermenterVolumeL,
    fermenterWeightKg: batch.equipmentFermenterWeightKg,
    fermenterLossL: batch.equipmentFermenterLossL,
    trubLossL: batch.equipmentTrubLossL,
    systemLossPct: batch.equipmentSystemLossPct,
    tempContractionPct: batch.equipmentTempContractionPct,
    boilPotDiameter: batch.equipmentBoilPotDiameter,
    spargeWaterPotDiameter: batch.equipmentSpargeWaterPotDiameter,
  } : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold break-words sm:text-3xl">{batch.name}</h1>
          <div className="flex items-center gap-1.5 mt-0.5 text-sm text-muted-foreground">
            {batch.style && <span>{batch.style}</span>}
            {batch.draft && <Pencil className="h-3 w-3" />}
            <SaveStatus className="ml-2" />
          </div>
        </div>
        
        <div className="shrink-0">
          <BatchActions>
            <ExportBeerJsonButton batchId={id} />
            <form action={copyWithId}>
              <Button type="submit" variant="outline" size="icon" title="Copy batch" aria-label="Copy batch">
                <Copy className="h-4 w-4" />
              </Button>
            </form>
            <DeleteBatchDialog batchName={batch.name} deleteAction={deleteWithId} />
          </BatchActions>
        </div>
      </div>

      {batch.type === "beer" ? (
        <BeerSections
          batchId={id}
          batch={batch}
          equipment={allEquipment}
          grains={batch.grains}
          hops={batch.hops}
          yeasts={batch.yeasts}
          allGrains={allGrains}
          allHops={allHops}
          allYeasts={allYeasts}
          updateAction={updateWithId}
          updateNotesAction={updateNotesWithId}
          updateTargetStatsAction={updateTargetStatsWithId}
          addGrainAction={addGrainWithId}
          updateGrainAction={updateGrainWithId}
          deleteGrainAction={deleteGrainWithId}
          addHopAction={addHopWithId}
          updateHopAction={updateHopWithId}
          deleteHopAction={deleteHopWithId}
          addYeastAction={addYeastWithId}
          updateYeastAction={updateYeastWithId}
          deleteYeastAction={deleteYeastWithId}
          waterProfiles={allWaterProfiles}
          sourceWaterProfile={batch.sourceWaterProfile}
          targetWaterProfile={batch.targetWaterProfile}
          sourceWaterSnapshot={batch.sourceWaterProfile ? {
            caPpm:   batch.sourceCaPpm   ?? batch.sourceWaterProfile.caPpm   ?? 0,
            mgPpm:   batch.sourceMgPpm   ?? batch.sourceWaterProfile.mgPpm   ?? 0,
            naPpm:   batch.sourceNaPpm   ?? batch.sourceWaterProfile.naPpm   ?? 0,
            clPpm:   batch.sourceClPpm   ?? batch.sourceWaterProfile.clPpm   ?? 0,
            so4Ppm:  batch.sourceSo4Ppm  ?? batch.sourceWaterProfile.so4Ppm  ?? 0,
            znPpm:   batch.sourceZnPpm   ?? batch.sourceWaterProfile.znPpm   ?? null,
            hco3Ppm: batch.sourceHco3Ppm ?? batch.sourceWaterProfile.hco3Ppm ?? null,
            pH:      batch.sourceWaterPh ?? batch.sourceWaterProfile.pH      ?? null,
          } : null}
          targetWaterSnapshot={batch.targetWaterProfile ? {
            caPpm:   batch.targetCaPpm   ?? batch.targetWaterProfile.caPpm   ?? 0,
            mgPpm:   batch.targetMgPpm   ?? batch.targetWaterProfile.mgPpm   ?? 0,
            naPpm:   batch.targetNaPpm   ?? batch.targetWaterProfile.naPpm   ?? 0,
            clPpm:   batch.targetClPpm   ?? batch.targetWaterProfile.clPpm   ?? 0,
            so4Ppm:  batch.targetSo4Ppm  ?? batch.targetWaterProfile.so4Ppm  ?? 0,
            znPpm:   batch.targetZnPpm   ?? batch.targetWaterProfile.znPpm   ?? null,
            hco3Ppm: batch.targetHco3Ppm ?? batch.targetWaterProfile.hco3Ppm ?? null,
            pH:      batch.targetWaterPh ?? batch.targetWaterProfile.pH      ?? null,
          } : null}
          updateBatchWaterAction={updateBatchWaterWithId}
          updateBatchWaterSnapshotAction={updateBatchWaterSnapshotWithId}
          updateSaltAdditionsAction={updateSaltAdditionsWithId}
          updateBoilTimesAction={updateBoilTimesWithId}
          updateMashParamsAction={updateMashParamsWithId}
          updateMashSettingsAction={updateMashSettingsWithId}
          initialMashMode={batch.mashMode}
          initialMashRatioLKg={batch.mashRatioLKg}
          initialMashInfuseTempC={batch.mashInfuseTempC}
          initialDecoctionBoilTempC={batch.decoctionBoilTempC}
          initialMashCoolingRateCH={batch.mashCoolingRateCH}
          mashSteps={batch.mashSteps}
          createMashStepAction={createMashStepWithId}
          updateMashStepAction={updateMashStep}
          deleteMashStepAction={deleteMashStep}
          brewdayData={batch.brewdayData}
          updateBrewdayDataAction={updateBrewdayDataWithId}
          allKegs={allKegs}
          equipmentSnapshot={equipmentSnapshot}
          updateEquipmentSnapshotAction={updateEquipmentSnapshotWithId}
          tastings={tastings}
          deleteTastingAction={deleteTastingWithId}
          importTastingAction={importTastingWithId}
          saltAdditions={{
            saltChalkGL: batch.saltChalkGL,
            saltBakingSodaGL: batch.saltBakingSodaGL,
            saltGypsumGL: batch.saltGypsumGL,
            saltCaCl2GL: batch.saltCaCl2GL,
            saltEpsomGL: batch.saltEpsomGL,
            saltNaClGL: batch.saltNaClGL,
          }}
          acidAddition={{ mashAcidType: batch.mashAcidType ?? "lactic", mashAcidDose: batch.mashAcidDose ?? null }}
          updateAcidAdditionAction={updateAcidAdditionWithId}
          sourceWaterTds={batch.sourceWaterTds ?? null}
          finalWaterTds={batch.finalWaterTds ?? null}
          updateWaterTdsAction={updateWaterTdsWithId}
        />
      ) : (
        <BatchForm batch={batch} equipment={allEquipment} updateAction={updateWithId} updateNotesAction={updateNotesWithId} />
      )}
    </div>
  );
}