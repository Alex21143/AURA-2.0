import { PageContainer } from "@/components/shell/AppShell";

export function PageSkeleton() {
  return (
    <PageContainer>
      <div aria-busy="true" aria-label="Loading" className="space-y-6">
        <div className="skeleton h-4 w-28 rounded-full" />
        <div className="skeleton h-16 w-2/3 max-w-xl rounded-3xl" />
        <div className="grid grid-cols-2 gap-4 pt-6 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="skeleton aspect-square rounded-[26px]" />
          ))}
        </div>
      </div>
    </PageContainer>
  );
}
