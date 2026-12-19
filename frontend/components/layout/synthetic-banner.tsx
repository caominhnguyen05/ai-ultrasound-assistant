import { Alert, AlertDescription } from "@/components/ui/alert";

export function SyntheticBanner() {
  return (
    <Alert
      role="note"
      className="rounded-none border-x-0 border-t-0 border-amber-300 bg-amber-100 text-amber-950"
    >
      <AlertDescription className="text-amber-950">
        Bản demo – chỉ dùng dữ liệu giả lập. Không nhập thông tin người bệnh thật.
      </AlertDescription>
    </Alert>
  );
}
