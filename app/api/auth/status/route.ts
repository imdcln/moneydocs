import { NextResponse } from "next/server";
import { isGoogleConfigured } from "@/lib/auth";

export async function GET() {
  const iosClientId =
    process.env.GOOGLE_IOS_CLIENT_ID ||
    process.env.NEXT_PUBLIC_GOOGLE_IOS_CLIENT_ID ||
    null;

  return NextResponse.json({
    googleConfigured: isGoogleConfigured,
    googleWebClientId: isGoogleConfigured ? process.env.GOOGLE_CLIENT_ID ?? null : null,
    googleIosClientId: iosClientId && !iosClientId.startsWith("REPLACE") ? iosClientId : null,
  });
}
