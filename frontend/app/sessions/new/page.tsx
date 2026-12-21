import { PageContainer } from "@/components/layout/page-container";
import { NewSessionForm } from "@/components/session/new-session-form";

export default function NewSessionPage() {
  return (
    <main className="flex-1">
      <PageContainer className="py-8">
        <div className="max-w-4xl">
          <NewSessionForm />
        </div>
      </PageContainer>
    </main>
  );
}
