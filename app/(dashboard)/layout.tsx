import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { connectDB } from "@/lib/mongoose";
import User from "@/models/User";
import BottomNav from "@/components/admin/BottomNav";
import AddTransactionModal from "@/components/admin/AddTransactionModal";
import { AdminModalProvider } from "@/hooks/useAdminModal";
import { ToastProvider } from "@/components/ui/Toast";
import { WalletProvider } from "@/hooks/useWalletContext";
import SessionDeviceWatcher from "@/components/admin/SessionDeviceWatcher";
import WrappedAutoLaunch from "@/components/wrapped/WrappedAutoLaunch";
import { canAccessWrapped } from "@/lib/wrappedAccess";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  if (!session?.user?.email) {
    redirect("/auth/signin");
  }

  // Fast server-side check: If this device was explicitly revoked by another session,
  // abort dashboard rendering immediately and redirect straight to sign-in.
  const cookieStore = await cookies();
  const headerList = await headers();
  const cookieDeviceId = cookieStore.get("dclne_device_id")?.value;
  const headerDeviceId = headerList.get("x-device-id");
  const deviceId = (headerDeviceId || cookieDeviceId || "").trim();

  if (deviceId && session.user.email) {
    try {
      await connectDB();
      const userDoc = (await User.findOne({ email: session.user.email.toLowerCase().trim() })
        .select("revokedDeviceIds")
        .lean()) as { revokedDeviceIds?: string[] } | null;

      if (userDoc && Array.isArray(userDoc.revokedDeviceIds) && userDoc.revokedDeviceIds.includes(deviceId)) {
        redirect("/auth/signin?disconnected=1");
      }
    } catch (err: unknown) {
      // In Next.js, redirect() throws an internal NEXT_REDIRECT error that MUST be rethrown!
      if (err && typeof err === "object" && "digest" in err && String((err as any).digest).startsWith("NEXT_REDIRECT")) {
        throw err;
      }
      // On genuine DB glitch, allow layout to proceed and let SessionDeviceWatcher verify on client
    }
  }

  const wrappedAccess = canAccessWrapped(session.user.email);

  return (
    <WalletProvider>
      <AdminModalProvider>
        <ToastProvider>
          <div className="dashboard-shell min-h-screen bg-[#0c0d10] text-slate-100">
            {/* Real-time active session watcher: kicks out disconnected devices immediately */}
            <SessionDeviceWatcher />

            {/* Automatically open Wrapped once on first visit during Dec 30 to Jan 30 */}
            <WrappedAutoLaunch
              userEmail={session.user.email}
              isPublicWindow={wrappedAccess.isPublicWindow}
              wrappedYear={wrappedAccess.wrappedYear}
            />

            {/* Dedicated route-level favicon enforcement */}
            <link rel="icon" href="/assets/icons/MoneyDocs_Logomark_Square.png" type="image/png" />
            <link rel="shortcut icon" href="/assets/icons/MoneyDocs_Logomark_Square.png" />
            <link rel="apple-touch-icon" href="/assets/icons/MoneyDocs_Logomark_Square.png" />

            {/* Main content container */}
            <main className="w-full pt-safe">{children}</main>

            {/* Floating Add Transaction Modal (controlled by BottomNav FAB) */}
            <AddTransactionModal />

            {/* Persistent Bottom Navigation */}
            <BottomNav />
          </div>
        </ToastProvider>
      </AdminModalProvider>
    </WalletProvider>
  );
}
