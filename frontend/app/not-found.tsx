import { HistoryLink } from "@/components/common/history-link";
import { PageContainer } from "@/components/layout/page-container";

export default function NotFound() {
  return (
    <main className="flex-1">
      <PageContainer className="grid justify-items-start gap-3 py-6">
        <h1 className="text-xl font-semibold">Không tìm thấy trang</h1>
        <p className="text-sm text-muted-foreground">Địa chỉ này không tồn tại.</p>
        <HistoryLink />
      </PageContainer>
    </main>
  );
}
