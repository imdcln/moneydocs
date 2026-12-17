import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongoose";
import User from "@/models/User";
import Wallet from "@/models/Wallet";
import SavingsPlan from "@/models/SavingsPlan";
import { getExchangeRates, convertCurrency } from "@/lib/currency";
import { getUserWalletPermissions } from "@/lib/walletPermissions";
import { computeSavingsPlanState } from "../route";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  const userEmail = session.user.email.toLowerCase().trim();
  const user = (await User.findOne({ email: userEmail })
    .select("_id email baseCurrency")
    .lean()) as { _id: mongoose.Types.ObjectId; email: string; baseCurrency?: string } | null;

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { walletId, allocationId, note } = body;

    if (!walletId || !mongoose.Types.ObjectId.isValid(String(walletId))) {
      return NextResponse.json({ error: "Valid target wallet is required." }, { status: 400 });
    }

    const wallet = await Wallet.findOne({
      _id: walletId,
      $or: [
        { userId: user._id },
        { sharedWith: { $elemMatch: { email: userEmail, status: "ACCEPTED" } } },
      ],
    });

    if (!wallet) {
      return NextResponse.json({ error: "Target wallet not found." }, { status: 404 });
    }

    const isOwner = String(wallet.userId) === String(user._id);
    if (!isOwner) {
      const perms = getUserWalletPermissions(wallet as any, userEmail, String(user._id));
      if (!perms.transactions.create) {
        return NextResponse.json(
          { error: "You do not have permission to deposit into this shared wallet." },
          { status: 403 }
        );
      }
    }

    const state = await computeSavingsPlanState(user._id, "TWD");
    if (
      !state.hasPlan ||
      !state.plan ||
      !state.evaluation ||
      !state.allocationResult ||
      !state.overallTransferStatus
    ) {
      return NextResponse.json({ error: "Savings Plan not found." }, { status: 404 });
    }

    let transferAmount = 0;
    let targetLabel = state.plan.name;
    let targetAllocationObjectId: mongoose.Types.ObjectId | undefined;

    if (allocationId) {
      const alloc = state.allocationResult.allocations.find(
        (a) => a.id === String(allocationId)
      );
      if (!alloc) {
        return NextResponse.json({ error: "Allocation item not found." }, { status: 404 });
      }
      if (!alloc.isTargetReached) {
        return NextResponse.json(
          { error: `"${alloc.name}" has not reached 100% of its target yet.` },
          { status: 400 }
        );
      }
      if (alloc.remainingTransferable <= 0) {
        return NextResponse.json(
          { error: `"${alloc.name}" has already been transferred to a wallet.` },
          { status: 400 }
        );
      }
      transferAmount = alloc.remainingTransferable;
      targetLabel = alloc.name;
      targetAllocationObjectId = new mongoose.Types.ObjectId(alloc.id);
    } else {
      if (!state.evaluation.isPlanTargetReached) {
        return NextResponse.json(
          { error: "Overall Savings Plan target has not been reached yet." },
          { status: 400 }
        );
      }
      if (state.overallTransferStatus.remainingTransferable <= 0) {
        return NextResponse.json(
          { error: "Savings Plan target has already been transferred." },
          { status: 400 }
        );
      }
      transferAmount = state.overallTransferStatus.remainingTransferable;
    }

    const rates = await getExchangeRates("IDR");
    const planCurrency = state.plan.currency || "TWD";
    const walletCurrency = wallet.currency || "IDR";
    const convertedAmount =
      planCurrency === walletCurrency
        ? transferAmount
        : Math.round(convertCurrency(transferAmount, planCurrency, walletCurrency, rates) * 100) / 100;

    // Update wallet balance directly WITHOUT creating INCOME/EXPENSE transactions
    // so existing income, expense, and budget totals are never double-counted or corrupted.
    await Wallet.findByIdAndUpdate(wallet._id, {
      $inc: { balance: convertedAmount },
    });

    const planDoc = await SavingsPlan.findOne({ userId: user._id });
    if (planDoc) {
      if (targetAllocationObjectId) {
        const sub = planDoc.allocations.find(
          (a) => String(a._id) === String(targetAllocationObjectId)
        );
        if (sub) {
          sub.transferredAmount = (sub.transferredAmount || 0) + transferAmount;
          sub.lastTransferredAt = new Date();
          sub.lastTransferredWalletId = wallet._id;
        }
      }

      planDoc.planTransfers.push({
        allocationId: targetAllocationObjectId,
        allocationName: targetLabel,
        walletId: wallet._id,
        walletName: wallet.name,
        amount: transferAmount,
        convertedAmount,
        walletCurrency,
        note: typeof note === "string" ? note.trim().slice(0, 200) : undefined,
        transferredAt: new Date(),
      } as any);

      planDoc.activityLogs.unshift({
        _id: new mongoose.Types.ObjectId(),
        type: "GOAL_TRANSFER",
        title: `Goal transferred: ${targetLabel}`,
        message: `Transferred ${transferAmount.toLocaleString()} ${planCurrency} from "${targetLabel}" into "${wallet.name}".`,
        amount: transferAmount,
        walletId: wallet._id,
        walletName: wallet.name,
        createdAt: new Date(),
      });

      await planDoc.save();
    }

    const updatedState = await computeSavingsPlanState(user._id, "TWD");
    return NextResponse.json({
      success: true,
      transferred: {
        amount: transferAmount,
        currency: planCurrency,
        convertedAmount,
        walletCurrency,
        walletName: wallet.name,
        targetLabel,
      },
      ...updatedState,
    });
  } catch (error) {
    console.error("[savings-plan/transfer POST] Error:", error);
    return NextResponse.json({ error: "Failed to transfer savings to wallet" }, { status: 500 });
  }
}
