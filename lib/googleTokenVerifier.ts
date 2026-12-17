import { OAuth2Client } from "google-auth-library";
import { connectDB } from "@/lib/mongoose";
import User from "@/models/User";
import Account from "@/models/Account";

const oauthClient = new OAuth2Client();

export interface VerifiedGoogleProfile {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
}

function getAllowedGoogleAudiences(): string[] {
  return [
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_IOS_CLIENT_ID,
    process.env.NEXT_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  ].filter((id): id is string => Boolean(id && !id.startsWith("REPLACE")));
}

/**
 * Verifies a Google OpenID Connect ID token issued by the native Google Sign-In SDK
 * and returns the verified user profile. Throws if invalid or unverified.
 */
export async function verifyGoogleIdToken(
  idToken: string
): Promise<VerifiedGoogleProfile> {
  const audiences = getAllowedGoogleAudiences();
  if (audiences.length === 0) {
    throw new Error("Google OAuth is not configured on this server.");
  }

  const ticket = await oauthClient.verifyIdToken({
    idToken,
    audience: audiences,
  });

  const payload = ticket.getPayload();
  if (!payload || !payload.sub || !payload.email) {
    throw new Error("Google ID token is missing required claims.");
  }

  if (!payload.email_verified) {
    throw new Error("Google account email is not verified.");
  }

  return {
    sub: payload.sub,
    email: payload.email.toLowerCase().trim(),
    name: payload.name,
    picture: payload.picture,
  };
}

/**
 * Finds or creates a User and links their Google & Credentials Account records.
 * Used by both web Google OAuth and native Google Sign-In.
 */
export async function upsertGoogleUserAndAccount(params: {
  email: string;
  providerAccountId: string;
  name?: string | null;
  image?: string | null;
}) {
  await connectDB();
  const cleanEmail = params.email.toLowerCase().trim();

  const existingUser = await User.findOne({ email: cleanEmail }).select(
    "+password +passwordHash"
  );

  let targetUser = existingUser;

  if (!existingUser) {
    targetUser = await User.create({
      name: params.name ?? cleanEmail.split("@")[0],
      email: cleanEmail,
      image: params.image ?? undefined,
      googleId: params.providerAccountId,
      passwordHash: null,
      password: null,
      authProvider: "google",
      isVerified: true,
      baseCurrency: "IDR",
      hasCompletedOnboarding: false,
    });

    await Account.findOneAndUpdate(
      { provider: "google", providerAccountId: params.providerAccountId },
      {
        userId: targetUser._id,
        provider: "google",
        providerAccountId: params.providerAccountId,
        emailVerified: true,
        type: "oauth",
      },
      { upsert: true, new: true }
    );
  } else {
    existingUser.googleId = params.providerAccountId;
    existingUser.isVerified = true;
    if (params.image && !existingUser.image) {
      existingUser.image = params.image;
    }
    await existingUser.save();

    await Account.findOneAndUpdate(
      { provider: "google", providerAccountId: params.providerAccountId },
      {
        userId: existingUser._id,
        provider: "google",
        providerAccountId: params.providerAccountId,
        emailVerified: true,
        type: "oauth",
      },
      { upsert: true, new: true }
    );

    const hasExistingPassword = Boolean(
      existingUser.passwordHash || existingUser.password
    );
    if (hasExistingPassword) {
      await Account.findOneAndUpdate(
        { provider: "credentials", providerAccountId: cleanEmail },
        {
          userId: existingUser._id,
          provider: "credentials",
          providerAccountId: cleanEmail,
          emailVerified: true,
          type: "credentials",
        },
        { upsert: true, setDefaultsOnInsert: true }
      );
    }
  }

  return targetUser!;
}
