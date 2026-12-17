import type { Metadata } from "next";
import { ToastProvider } from "@/components/ui/Toast";

export const metadata: Metadata = {
  title: "Authentication",
  description: "Sign in or create an account for Money Docs",
  icons: {
    icon: "/assets/icons/MoneyDocs_Logomark_Circle.png",
    shortcut: "/assets/icons/MoneyDocs_Logomark_Circle.png",
    apple: "/assets/icons/MoneyDocs_Logomark_Square.png",
  },
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ToastProvider>
      <link rel="icon" href="/assets/icons/MoneyDocs_Logomark_Circle.png" type="image/png" />
      <link rel="shortcut icon" href="/assets/icons/MoneyDocs_Logomark_Circle.png" />
      <link rel="apple-touch-icon" href="/assets/icons/MoneyDocs_Logomark_Square.png" />
      {children}
    </ToastProvider>
  );
}