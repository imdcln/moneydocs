import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongoose";
import User from "@/models/User";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { subscription, fcmToken, deviceId, userAgent } = await req.json();

    const isFcm = typeof fcmToken === "string" && fcmToken.trim().length > 0;
    const isWebPush = Boolean(subscription && subscription.endpoint && subscription.keys);

    if (!isFcm && !isWebPush) {
      return NextResponse.json({ error: "Invalid subscription payload" }, { status: 400 });
    }

    const endpoint = isFcm ? `fcm:${fcmToken.trim()}` : subscription.endpoint;

    await connectDB();
    const user = await User.findOne({ email: session.user.email });
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Check if endpoint already exists for user
    const existingIndex = (user.pushSubscriptions || []).findIndex(
      (sub) => sub.endpoint === endpoint
    );

    const nextSub = isFcm
      ? {
          type: "fcm" as const,
          endpoint,
          fcmToken: fcmToken.trim(),
          deviceId: deviceId || (existingIndex >= 0 ? user.pushSubscriptions![existingIndex].deviceId : undefined),
          userAgent: userAgent || (existingIndex >= 0 ? user.pushSubscriptions![existingIndex].userAgent : undefined),
          createdAt: new Date(),
        }
      : {
          type: "web" as const,
          endpoint,
          keys: subscription.keys,
          deviceId: deviceId || (existingIndex >= 0 ? user.pushSubscriptions![existingIndex].deviceId : undefined),
          userAgent: userAgent || (existingIndex >= 0 ? user.pushSubscriptions![existingIndex].userAgent : undefined),
          createdAt: new Date(),
        };

    if (existingIndex >= 0) {
      user.pushSubscriptions![existingIndex] = nextSub;
    } else {
      if (!user.pushSubscriptions) user.pushSubscriptions = [];
      user.pushSubscriptions.push(nextSub);
    }

    await user.save();

    return NextResponse.json({
      success: true,
      message: "Push notifications subscribed successfully",
    });
  } catch (error) {
    console.error("POST /api/notifications/push-subscribe error:", error);
    return NextResponse.json({ error: "Failed to save push subscription" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { endpoint } = await req.json();
    if (!endpoint) {
      return NextResponse.json({ error: "Endpoint required" }, { status: 400 });
    }

    await connectDB();
    await User.updateOne(
      { email: session.user.email },
      {
        $pull: { pushSubscriptions: { endpoint } },
      }
    );

    return NextResponse.json({ success: true, message: "Unsubscribed successfully" });
  } catch (error) {
    console.error("DELETE /api/notifications/push-subscribe error:", error);
    return NextResponse.json({ error: "Failed to unsubscribe" }, { status: 500 });
  }
}
