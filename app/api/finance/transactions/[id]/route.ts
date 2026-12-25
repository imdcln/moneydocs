import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongoose";
import Transaction from "@/models/Transaction";
import Wallet from "@/models/Wallet";
import User from "@/models/User";
import EventModel from "@/models/Event";
import { getExchangeRates, convertCurrency, convertToIDR } from "@/lib/currency";
import { isLoanCategory, isClaimableCategory } from "@/lib/categories";
import { notifyWalletTransactionActivity } from "@/lib/walletNotifications";
import { getUserWalletPermissions } from "@/lib/walletPermissions";
import {
  appendSavingsActivityLog,
  checkSavingsBalanceGuard,
  type SavingsBalanceGuardResult,
} from "@/lib/savingsDrawdown";

async function getAuthContext(): Promise<{ userId: string; userEmail: string } | null> {
  const session = await auth();
  if (!session?.user?.email) return null;
  const userEmail = session.user.email.toLowerCase();
  await connectDB();
  const user = (await User.findOne({ email: userEmail }).lean()) as {
    _id: { toString(): string };
  } | null;
  if (!user) return null;
  return { userId: String(user._id), userEmail };
}

async function getUserId(): Promise<string | null> {
  const ctx = await getAuthContext();
  return ctx ? ctx.userId : null;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthContext();
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { userId, userEmail } = authCtx;

  const { id } = await params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid transaction ID" }, { status: 400 });
  }

  await connectDB();
  const tx = await Transaction.findById(id)
    .populate({ path: "walletId", select: "name icon currency balance sharedWith userId ownerEmail", strictPopulate: false })
    .populate({ path: "eventId", select: "name icon currency status", strictPopulate: false })
    .lean();

  if (!tx) {
    return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
  }

  const isOwnerOfTx = String((tx as any).userId) === String(userId);

  if (!isOwnerOfTx) {
    if (!tx.walletId) {
      return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
    }
    const walletObj = typeof tx.walletId === "object" ? tx.walletId : await Wallet.findById(tx.walletId).lean();
    const perms = getUserWalletPermissions(walletObj as any, userEmail, userId);
    if (!perms.transactions.read) {
      return NextResponse.json({ error: "You do not have permission to view this transaction" }, { status: 403 });
    }
  }

  return NextResponse.json({ transaction: tx });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid transaction ID" }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "Request body is required" }, { status: 400 });
  }

  await connectDB();
  const oldTx = await Transaction.findById(id);
  if (!oldTx) {
    return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
  }

  const session = await auth();
  const userEmail = session?.user?.email?.toLowerCase();
  const isOwnerOfTx = String(oldTx.userId) === String(userId);

  if (!isOwnerOfTx) {
    if (!oldTx.walletId) {
      return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
    }
    const oldWallet = await Wallet.findById(oldTx.walletId).lean();
    const perms = getUserWalletPermissions(oldWallet as any, userEmail, userId);
    if (!perms.transactions.update) {
      return NextResponse.json({ error: "You do not have permission to edit this transaction" }, { status: 403 });
    }
  }

  const usdRates = await getExchangeRates("USD");
  const updates: Record<string, unknown> = {};

  // Check which fields are being changed
  const newType = body.type !== undefined ? body.type : oldTx.type;
  const newAmount = body.amount !== undefined ? Number(body.amount) : oldTx.amount;
  const newCurrency = body.currency !== undefined ? String(body.currency).toUpperCase() : oldTx.currency;
  
  let newWalletId = oldTx.walletId ? String(oldTx.walletId) : undefined;
  if (body.walletId !== undefined) {
    if (body.walletId && body.walletId !== "ALL" && mongoose.Types.ObjectId.isValid(body.walletId)) {
      newWalletId = String(body.walletId);
    } else if (body.walletId === null || body.walletId === "" || body.walletId === "ALL") {
      newWalletId = undefined;
    }
  }

  // If amount, type, currency, wallet, or receivable/debt subtype changed, adjust wallet balances
  const amountChanged =
    body.amount !== undefined && newAmount !== oldTx.amount;
  const typeChanged = body.type !== undefined && newType !== oldTx.type;
  const currencyChanged = body.currency !== undefined && newCurrency !== oldTx.currency;
  const walletChanged =
    body.walletId !== undefined && newWalletId !== (oldTx.walletId ? String(oldTx.walletId) : undefined);
  const nextCategoryForCheck = body.category !== undefined ? body.category : oldTx.category;
  const nextSubCategoryForCheck = body.subCategory !== undefined ? body.subCategory : oldTx.subCategory;
  const subtypeChanged =
    (oldTx.type === "RECEIVABLE" || newType === "RECEIVABLE") &&
    isClaimableCategory(oldTx.category, oldTx.subCategory) !== isClaimableCategory(nextCategoryForCheck, nextSubCategoryForCheck) ||
    (oldTx.type === "DEBT" || newType === "DEBT") &&
    isLoanCategory(oldTx.category, oldTx.subCategory) !== isLoanCategory(nextCategoryForCheck, nextSubCategoryForCheck);

  let savingsWarning: string | undefined;
  let savingsFloorMeta: { shortfall?: number; projectedBalance?: number; expectedMinimum?: number } | undefined;

  if (amountChanged || typeChanged || currencyChanged || walletChanged || subtypeChanged) {
    if (isNaN(newAmount) || !isFinite(newAmount) || newAmount <= 0) {
      return NextResponse.json({ error: "Invalid amount value" }, { status: 400 });
    }

    // Check Savings Plan Balance Guard before applying edits
    const guardDeltas: Array<{ walletId: string; walletCurrency: string; delta: number }> = [];
    if (oldTx.walletId) {
      const oldW = await Wallet.findById(oldTx.walletId).select("currency").lean();
      if (oldW) {
        const oldWCurr = (oldW as { currency?: string }).currency || "IDR";
        const oldAmtW = convertCurrency(oldTx.amount, oldTx.currency || "IDR", oldWCurr, usdRates);
        const oldIsLoanG = isLoanCategory(oldTx.category, oldTx.subCategory);
        const oldIsClaimG = isClaimableCategory(oldTx.category, oldTx.subCategory);
        const rbDelta =
          oldTx.type === "EXPENSE" || (oldTx.type === "RECEIVABLE" && !oldIsClaimG) ? oldAmtW :
          (oldTx.type === "INCOME" || (oldTx.type === "DEBT" && oldIsLoanG)) ? -oldAmtW : 0;
        if (rbDelta !== 0) {
          guardDeltas.push({ walletId: String(oldTx.walletId), walletCurrency: oldWCurr, delta: rbDelta });
        }
      }
    }
    if (newWalletId) {
      const newW = await Wallet.findById(newWalletId).select("currency").lean();
      if (newW) {
        const newWCurr = (newW as { currency?: string }).currency || "IDR";
        const newAmtW = convertCurrency(newAmount, newCurrency, newWCurr, usdRates);
        const nextCatG = body.category !== undefined ? body.category : oldTx.category;
        const nextSubG = body.subCategory !== undefined ? body.subCategory : oldTx.subCategory;
        const newIsLoanG = isLoanCategory(nextCatG, nextSubG);
        const newIsClaimG = isClaimableCategory(nextCatG, nextSubG);
        const hasExistingPayG = oldTx.debtPayments && Array.isArray(oldTx.debtPayments) && oldTx.debtPayments.length > 0;
        const skipExpG = oldTx.type === "DEBT" && newType === "EXPENSE" && hasExistingPayG;
        const appDelta =
          skipExpG ? 0 :
          newType === "INCOME" || (newType === "DEBT" && newIsLoanG) ? newAmtW :
          newType === "EXPENSE" || (newType === "RECEIVABLE" && !newIsClaimG) ? -newAmtW : 0;
        if (appDelta !== 0) {
          guardDeltas.push({ walletId: String(newWalletId), walletCurrency: newWCurr, delta: appDelta });
        }
      }
    }
    if (guardDeltas.length > 0) {
      const guard: SavingsBalanceGuardResult = await checkSavingsBalanceGuard(
        userId,
        guardDeltas,
        { confirmBelowFloor: Boolean(body.confirmBelowFloor) }
      ).catch(() => ({ allowed: true, mode: "OFF" as const }));
      if (!guard.allowed && guard.requiresConfirm) {
        return NextResponse.json(
          {
            error: guard.error || "This edit dips below your Savings Plan Safety Floor. Save anyway?",
            requiresConfirm: true,
            code: "SAVINGS_FLOOR_CONFIRM",
            warning: guard.warning,
            shortfall: guard.shortfall,
            projectedBalance: guard.projectedBalance,
            expectedMinimum: guard.expectedMinimum,
            currency: guard.currency,
          },
          { status: 409 }
        );
      }
      if (guard.warning) {
        savingsWarning = guard.warning;
        savingsFloorMeta = {
          shortfall: guard.shortfall,
          projectedBalance: guard.projectedBalance,
          expectedMinimum: guard.expectedMinimum,
        };
      }
    }

    // 1. Revert old delta from old wallet
    if (oldTx.walletId) {
      const oldWallet = await Wallet.findById(oldTx.walletId).select("currency").lean();
      if (oldWallet) {
        const oldWalletCurrency = (oldWallet as { currency?: string }).currency || "IDR";
        const oldAmtInWalletCurr = convertCurrency(
          oldTx.amount,
          oldTx.currency || "IDR",
          oldWalletCurrency,
          usdRates
        );
        const oldIsLoan = isLoanCategory(oldTx.category, oldTx.subCategory);
        const oldIsClaimable = isClaimableCategory(oldTx.category, oldTx.subCategory);
        const rollbackDelta =
          oldTx.type === "EXPENSE" || (oldTx.type === "RECEIVABLE" && !oldIsClaimable) ? oldAmtInWalletCurr :
          (oldTx.type === "INCOME" || (oldTx.type === "DEBT" && oldIsLoan)) ? -oldAmtInWalletCurr : 0;
        if (rollbackDelta !== 0) {
          await Wallet.findByIdAndUpdate(oldTx.walletId, { $inc: { balance: rollbackDelta } });
        }
      }
    }

    // 2. Apply new delta to new wallet
    if (newWalletId) {
      const newWallet = await Wallet.findById(newWalletId).lean();
      if (!newWallet) {
        return NextResponse.json({ error: "Wallet not found" }, { status: 404 });
      }
      const newPerms = getUserWalletPermissions(newWallet as any, userEmail, userId);
      if (!newPerms.transactions.create && !newPerms.transactions.update) {
        return NextResponse.json({ error: "You do not have permission to assign transactions to this wallet" }, { status: 403 });
      }
      const newWalletCurrency = (newWallet as { currency?: string }).currency || "IDR";
      const newAmtInWalletCurr = convertCurrency(
        newAmount,
        newCurrency,
        newWalletCurrency,
        usdRates
      );
        const nextCategory = body.category !== undefined ? body.category : oldTx.category;
        const nextSubCategory = body.subCategory !== undefined ? body.subCategory : oldTx.subCategory;
        const newIsLoan = isLoanCategory(nextCategory, nextSubCategory);
        const newIsClaimable = isClaimableCategory(nextCategory, nextSubCategory);
        const hasExistingPayments = oldTx.debtPayments && Array.isArray(oldTx.debtPayments) && oldTx.debtPayments.length > 0;
        const skipExpenseDelta = oldTx.type === "DEBT" && newType === "EXPENSE" && hasExistingPayments;
        const applyDelta =
          skipExpenseDelta ? 0 :
          newType === "INCOME" || (newType === "DEBT" && newIsLoan) ? newAmtInWalletCurr :
          newType === "EXPENSE" || (newType === "RECEIVABLE" && !newIsClaimable) ? -newAmtInWalletCurr : 0;
        if (applyDelta !== 0) {
          await Wallet.findByIdAndUpdate(newWalletId, { $inc: { balance: applyDelta } });
        }
    }

    updates.amount = newAmount;
    updates.type = newType;
    updates.currency = newCurrency;
    updates.walletId = newWalletId ? new mongoose.Types.ObjectId(newWalletId) : null;

    // Recompute convertedAmountIDR
    let convertedAmountIDR = newAmount;
    if (newCurrency !== "IDR") {
      const idrRates = await getExchangeRates("IDR");
      convertedAmountIDR = convertToIDR(newAmount, newCurrency, idrRates);
    }
    updates.convertedAmountIDR = convertedAmountIDR;
  }

  if (body.title !== undefined) {
    updates.title = String(body.title).trim().slice(0, 100).replace(/[<>]/g, "");
  }
  if (body.category !== undefined) {
    updates.category = String(body.category).trim().slice(0, 50).replace(/[<>]/g, "");
  }
  if (body.subCategory !== undefined) {
    updates.subCategory = body.subCategory
      ? String(body.subCategory).trim().slice(0, 50).replace(/[<>]/g, "")
      : null;
  }
  if (body.date !== undefined) {
    updates.date = new Date(body.date);
  }
  if (body.description !== undefined) {
    updates.description = body.description
      ? String(body.description).trim().slice(0, 500).replace(/[<>]/g, "")
      : null;
  }
  if (body.debtParty !== undefined) {
    updates.debtParty = body.debtParty
      ? String(body.debtParty).trim().slice(0, 100).replace(/[<>]/g, "")
      : null;
  }
  if (body.debtDueDate !== undefined) {
    updates.debtDueDate = body.debtDueDate ? new Date(body.debtDueDate) : null;
  }
  if (body.debtInterestRate !== undefined) {
    updates.debtInterestRate = body.debtInterestRate ? Number(body.debtInterestRate) : null;
  }
  if (body.debtStatus !== undefined) {
    updates.debtStatus = body.debtStatus;
  }
  if (body.tags !== undefined && Array.isArray(body.tags)) {
    updates.tags = body.tags.map((t: unknown) => String(t).slice(0, 30).replace(/[<>]/g, ""));
  }
  if (body.receiptUrl !== undefined) {
    updates.receiptUrl = body.receiptUrl;
  }
  if (body.eventId !== undefined) {
    updates.eventId = body.eventId && mongoose.Types.ObjectId.isValid(body.eventId)
      ? new mongoose.Types.ObjectId(body.eventId)
      : null;
  }
  if (body.eventName !== undefined) {
    updates.eventName = body.eventName ? String(body.eventName).trim().slice(0, 100) : null;
  }
  if (body.eventCurrency !== undefined) {
    updates.eventCurrency = body.eventCurrency ? String(body.eventCurrency).trim().slice(0, 5).toUpperCase() : null;
  }
  if (body.withPeople !== undefined) {
    updates.withPeople = Array.isArray(body.withPeople)
      ? body.withPeople.map((p: unknown) => String(p).trim().slice(0, 50)).filter(Boolean)
      : [];
  }

  const updatedTx = await Transaction.findByIdAndUpdate(
    id,
    { $set: updates },
    { new: true }
  )
    .populate({ path: "walletId", select: "name icon currency", strictPopulate: false })
    .lean();

  // Notify wallet collaborators (fire-and-forget)
  const notifyWalletId = newWalletId || (oldTx.walletId ? String(oldTx.walletId) : null);
  if (notifyWalletId && updatedTx) {
    notifyWalletTransactionActivity({
      walletId: notifyWalletId,
      actorUserId: userId,
      action: "UPDATED",
      transaction: {
        _id: (updatedTx as { _id: unknown })._id,
        type: (updatedTx as { type?: string }).type,
        title: (updatedTx as { title?: string }).title,
        amount: (updatedTx as { amount?: number }).amount,
        currency: (updatedTx as { currency?: string }).currency,
      },
    }).catch(console.error);
  }

  if (savingsWarning && updatedTx) {
    appendSavingsActivityLog(userId, {
      type: "BALANCE_BELOW_FLOOR",
      title: "Balance dipped below safety floor",
      message: `Edited "${(updatedTx as { title?: string }).title || oldTx.title}": ${savingsWarning}`,
      amount: savingsFloorMeta?.shortfall,
      previousAmount: savingsFloorMeta?.expectedMinimum,
      newAmount: savingsFloorMeta?.projectedBalance,
      walletId: notifyWalletId || undefined,
    }).catch(() => {});
  }

  return NextResponse.json({
    success: true,
    transaction: updatedTx,
    ...(savingsWarning ? { savingsWarning } : {}),
  });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid transaction ID" }, { status: 400 });
  }

  await connectDB();
  const tx = await Transaction.findById(id);
  if (!tx) {
    return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
  }

  const delSession = await auth();
  const delUserEmail = delSession?.user?.email?.toLowerCase();
  const isOwnerOfTx = String(tx.userId) === String(userId);

  if (!isOwnerOfTx) {
    if (!tx.walletId) {
      return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
    }
    const wallet = await Wallet.findById(tx.walletId).lean();
    const perms = getUserWalletPermissions(wallet as any, delUserEmail, userId);
    if (!perms.transactions.delete) {
      return NextResponse.json({ error: "You do not have permission to delete this transaction" }, { status: 403 });
    }
  }

  const usdRates = await getExchangeRates("USD");

  const hasDebtPayments = tx.debtPayments && Array.isArray(tx.debtPayments) && tx.debtPayments.length > 0;
  const isReceivable = tx.type === "RECEIVABLE";

  if (tx.walletId && (!hasDebtPayments || isReceivable)) {
    const wallet = await Wallet.findById(tx.walletId).select("currency").lean();
    if (wallet) {
      const walletCurrency = (wallet as { currency?: string }).currency || "IDR";
      const amountInWalletCurrency = convertCurrency(
        tx.amount,
        tx.currency || "IDR",
        walletCurrency,
        usdRates
      );
      const isLoan = isLoanCategory(tx.category, tx.subCategory);
      const isClaimable = isClaimableCategory(tx.category, tx.subCategory);
      const rollbackDelta =
        tx.type === "EXPENSE" || (isReceivable && !isClaimable) ? amountInWalletCurrency :
        (tx.type === "INCOME" || (tx.type === "DEBT" && isLoan)) ? -amountInWalletCurrency : 0;
      if (rollbackDelta !== 0) {
        await Wallet.findByIdAndUpdate(tx.walletId, { $inc: { balance: rollbackDelta } });
      }
    }
  }

  // Revert any recorded payments/collections for this debt/loan/receivable
  if (hasDebtPayments) {
    for (const p of tx.debtPayments!) {
      if (p.walletId && p.amount > 0) {
        const pWallet = await Wallet.findById(p.walletId).select("currency").lean();
        if (pWallet) {
          const pWalletCurrency = (pWallet as { currency?: string }).currency || "IDR";
          const pAmt = convertCurrency(p.amount, p.currency || tx.currency || "IDR", pWalletCurrency, usdRates);
          await Wallet.findByIdAndUpdate(p.walletId, {
            $inc: { balance: isReceivable ? -pAmt : pAmt },
          });
        }
      }
    }
  }

  await Transaction.deleteOne({ _id: id });

  // Notify wallet collaborators (fire-and-forget)
  if (tx.walletId) {
    notifyWalletTransactionActivity({
      walletId: String(tx.walletId),
      actorUserId: userId,
      action: "DELETED",
      transaction: {
        _id: tx._id,
        type: tx.type,
        title: tx.title,
        amount: tx.amount,
        currency: tx.currency,
      },
    }).catch(console.error);
  }

  return NextResponse.json({ success: true });
}
