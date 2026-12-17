import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongoose";
import User from "@/models/User";
import SavingsPlan from "@/models/SavingsPlan";
import { validateRankPercentages, compactPriorityRanks, type SavingsAllocationInput } from "@/lib/savingsPlanUtils";
import { computeSavingsPlanState } from "../route";

async function getAuthenticatedUser() {
  const session = await auth();
  if (!session?.user?.email) return null;
  await connectDB();
  const user = (await User.findOne({ email: session.user.email.toLowerCase().trim() })
    .select("_id email baseCurrency")
    .lean()) as { _id: mongoose.Types.ObjectId; email: string; baseCurrency?: string } | null;
  return user;
}

export async function PUT(req: NextRequest) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const rawItems = Array.isArray(body.allocations) ? body.allocations : null;
    if (!rawItems) {
      return NextResponse.json({ error: "allocations array is required" }, { status: 400 });
    }

    const sanitized: SavingsAllocationInput[] = [];
    for (let i = 0; i < rawItems.length; i++) {
      const item = rawItems[i];
      const name = typeof item?.name === "string" ? item.name.trim() : "";
      const targetAmount = Number(item?.targetAmount);
      const priorityRank = Math.floor(Number(item?.priorityRank));
      const percentage = Number(item?.percentage);

      if (!name) {
        return NextResponse.json(
          { error: `Allocation item #${i + 1} requires a name.` },
          { status: 400 }
        );
      }
      if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
        return NextResponse.json(
          { error: `"${name}" must have a target goal greater than 0.` },
          { status: 400 }
        );
      }
      if (!Number.isFinite(priorityRank) || priorityRank < 1) {
        return NextResponse.json(
          { error: `"${name}" must have a priority rank of 1 or higher.` },
          { status: 400 }
        );
      }
      if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
        return NextResponse.json(
          { error: `"${name}" percentage must be between 0% and 100%.` },
          { status: 400 }
        );
      }

      sanitized.push({
        _id: item._id && mongoose.Types.ObjectId.isValid(String(item._id)) ? String(item._id) : undefined,
        name: name.slice(0, 80),
        targetAmount,
        priorityRank,
        percentage,
        order: i,
      });
    }

    const compacted = compactPriorityRanks(sanitized);

    // Normalize solo-rank items to 100% and strictly validate shared-rank sums
    const rankCounts = new Map<number, number>();
    for (const item of compacted) {
      rankCounts.set(item.priorityRank, (rankCounts.get(item.priorityRank) || 0) + 1);
    }
    for (const item of compacted) {
      if ((rankCounts.get(item.priorityRank) || 0) === 1) {
        item.percentage = 100;
      }
    }

    const validation = validateRankPercentages(compacted);
    if (!validation.valid) {
      return NextResponse.json(
        {
          error: validation.errors[0]?.message || "Shared-rank percentages must sum to 100%.",
          validationErrors: validation.errors,
        },
        { status: 400 }
      );
    }

    // Preserve transfer & spend history for existing allocation IDs
    const existingPlan = await SavingsPlan.findOne({ userId: user._id });
    const existingMap = new Map<
      string,
      {
        transferredAmount: number;
        spentAmount: number;
        lastTransferredAt?: Date;
        lastTransferredWalletId?: mongoose.Types.ObjectId;
      }
    >();
    if (existingPlan) {
      for (const a of existingPlan.allocations || []) {
        existingMap.set(String(a._id), {
          transferredAmount: a.transferredAmount ?? 0,
          spentAmount: a.spentAmount ?? 0,
          lastTransferredAt: a.lastTransferredAt,
          lastTransferredWalletId: a.lastTransferredWalletId,
        });
      }
    }

    const allocationsToSave = compacted.map((item) => {
      const prev = item._id ? existingMap.get(item._id) : undefined;
      return {
        ...(item._id ? { _id: new mongoose.Types.ObjectId(item._id) } : {}),
        name: item.name,
        targetAmount: item.targetAmount,
        priorityRank: item.priorityRank,
        percentage: item.percentage,
        order: item.order ?? 0,
        transferredAmount: prev?.transferredAmount ?? 0,
        spentAmount: prev?.spentAmount ?? 0,
        lastTransferredAt: prev?.lastTransferredAt,
        lastTransferredWalletId: prev?.lastTransferredWalletId,
      };
    });

    await SavingsPlan.findOneAndUpdate(
      { userId: user._id },
      {
        $set: { allocations: allocationsToSave },
        $setOnInsert: {
          name: "Savings Plan",
          targetAmount: 5000,
          currency: "TWD",
          periodType: "MONTH",
          surplusTriggerThreshold: 0,
        },
      },
      { upsert: true, new: true }
    );

    const state = await computeSavingsPlanState(user._id, "TWD");
    return NextResponse.json({ success: true, ...state });
  } catch (error) {
    console.error("[savings-plan/allocations PUT] Error:", error);
    return NextResponse.json({ error: "Failed to save allocation items" }, { status: 500 });
  }
}
