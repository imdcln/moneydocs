import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongoose";
import User from "@/models/User";
import Account from "@/models/Account";
import { verifyGoogleIdToken } from "@/lib/googleTokenVerifier";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const idToken = body?.idToken;
    if (!idToken || typeof idToken !== "string") {
      return NextResponse.json(
        { error: "Google ID token is required." },
        { status: 400 }
      );
    }

    const profile = await verifyGoogleIdToken(idToken);

    await connectDB();
    const loggedInUser = await User.findById(session.user.id);
    if (!loggedInUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const expectedEmail = loggedInUser.email.toLowerCase().trim();
    if (profile.email !== expectedEmail) {
      return NextResponse.json(
        {
          error: `Please select the Google account matching ${loggedInUser.email}.`,
          code: "GoogleEmailMismatch",
          expected: loggedInUser.email,
        },
        { status: 400 }
      );
    }

    const existingAcc = await Account.findOne({
      provider: "google",
      providerAccountId: profile.sub,
    });
    if (existingAcc && String(existingAcc.userId) !== String(loggedInUser._id)) {
      return NextResponse.json(
        {
          error: "This Google account is already linked to another Money Docs user.",
          code: "GoogleAccountAlreadyLinkedToOther",
        },
        { status: 409 }
      );
    }

    loggedInUser.googleId = profile.sub;
    loggedInUser.isVerified = true;
    if (profile.picture && !loggedInUser.image) {
      loggedInUser.image = profile.picture;
    }
    await loggedInUser.save();

    await Account.findOneAndUpdate(
      { provider: "google", providerAccountId: profile.sub },
      {
        userId: loggedInUser._id,
        provider: "google",
        providerAccountId: profile.sub,
        emailVerified: true,
        type: "oauth",
      },
      { upsert: true, new: true }
    );

    await Account.findOneAndUpdate(
      { provider: "credentials", providerAccountId: profile.email },
      { emailVerified: true },
      { new: false }
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[auth:link-google-native] error:", err);
    const message =
      err instanceof Error ? err.message : "Failed to link Google account.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
