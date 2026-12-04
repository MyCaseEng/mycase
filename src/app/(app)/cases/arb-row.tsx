"use client";
// A row of the arbitration list that opens like the expertise list: double click (or a finger tap) opens the file.
import { useRouter } from "next/navigation";

export default function ArbRow({ id, children }: { id: string; children: React.ReactNode }) {
  const router = useRouter();
  const open = () => router.push(`/cases/${id}`);
  return (
    <tr
      title="انقر مرتين لفتح ملف التحكيم"
      onClick={(e) => (e.nativeEvent as PointerEvent).pointerType === "touch" && open()}
      onDoubleClick={open}
      className="cursor-pointer border-t border-line hover:bg-background/60"
    >
      {children}
    </tr>
  );
}
