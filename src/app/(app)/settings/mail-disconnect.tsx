"use client";
import { useTransition } from "react";
import Confirm2 from "@/components/confirm2";
import { disconnectMail } from "../mail-actions";

export default function MailDisconnect() {
  const [pending, start] = useTransition();
  return pending ? <span className="text-sm text-muted">جارٍ الإلغاء…</span> : <Confirm2 label="إلغاء الربط" confirmLabel="تأكيد إلغاء الربط" onConfirm={() => start(() => disconnectMail())} />;
}
