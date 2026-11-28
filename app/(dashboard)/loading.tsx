import PageLoading from "@/components/ui/PageLoading";

export default function DashboardLoading() {
  return (
    <PageLoading
      title="Updating Ledger..."
      subtitle="Fetching your financial data"
      fullScreen={false}
      className="min-h-[70vh]"
    />
  );
}
