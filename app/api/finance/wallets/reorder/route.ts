import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongoose";
import User from "@/models/User";

async function handleReorder(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    let rawIds: unknown[] | null = null;

    if (Array.isArray(body?.walletIds)) {
      rawIds = body.walletIds;
    } else if (Array.isArray(body?.wallets)) {
      const sorted = [...body.wallets].sort(
        (a: { order?: unknown }, b: { order?: unknown }) =>
          (typeof a?.order === "number" ? a.order : 0) -
          (typeof b?.order === "number" ? b.order : 0)
      );
      rawIds = sorted.map((w: { id?: unknown; _id?: unknown }) => w?.id ?? w?._id);
    }

    if (!rawIds) {
      return NextResponse.json(
        { error: "walletIds must be an array" },
        { status: 400 }
      );
    }

    const validObjectIds = rawIds
      .filter((id): id is string => typeof id === "string" && mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));

    await connectDB();
    await User.findOneAndUpdate(
      { email: session.user.email.toLowerCase() },
      { $set: { walletOrder: validObjectIds } }
    );

    return NextResponse.json({
      success: true,
      walletOrder: validObjectIds.map((id) => id.toString()),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  return handleReorder(req);
}

export async function PUT(req: NextRequest) {
  return handleReorder(req);
}
