import type { Metadata } from "next";
import { ToastProvider } from "@/components/ui/Toast";

export const metadata: Metadata = {
  title: "Authentication",
  description: "Sign in or create an account for Money Docs",
  icons: {
    icon: "/assets/icons/favicon.svg",
    shortcut: "/assets/icons/favicon.svg",
    apple: "/assets/icons/favicon2.svg",
  },
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ToastProvider>
      <link rel="icon" href="/assets/icons/favicon.svg" type="image/svg+xml" />
      <link rel="shortcut icon" href="/assets/icons/favicon.svg" />
      <link rel="apple-touch-icon" href="/assets/icons/favicon2.svg" />
      {children}
    </ToastProvider>
  );
}