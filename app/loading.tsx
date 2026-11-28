import PageLoading from "@/components/ui/PageLoading";

export default function Loading() {
  return (
    <PageLoading
      title="Preparing workspace"
      subtitle="Syncing page state"
      fullScreen={false}
      className="min-h-[70vh]"
    />
  );
}
