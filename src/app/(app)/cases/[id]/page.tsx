import { notFound } from "next/navigation";
import { getCtx } from "@/lib/office";
import { getCase, listMembers, listNotes, listLetters, listRefs, listProcRows, getOfficeInfo, listBundle, kindOf, loadArb, listCases } from "@/lib/cases";
import { ARB_DEFAULT } from "@/lib/arb";
import ArbView from "./arb/arb-view";
import { getSettings } from "@/lib/settings";
import { caseAlerts, LEVEL_ORDER } from "@/lib/alerts";
import { createClient } from "@/lib/supabase/server";
import CaseView from "./view";
import { isQuestions, needsReply } from "@/lib/corr";

export default async function CasePage({ params }: PageProps<"/cases/[id]">) {
  const { id } = await params;
  const ctx = await getCtx();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [c, members, notes, letters, refs, settings, procRows, office, bundle] = await Promise.all([
    getCase(ctx.officeId, id),
    listMembers(ctx.officeId),
    listNotes(id),
    listLetters(id),
    listRefs(ctx.officeId, id),
    getSettings(ctx.officeId),
    listProcRows(id),
    getOfficeInfo(ctx.officeId),
    listBundle(id),
  ]);
  if (!c) notFound();
  if (kindOf(c) === "arbitration") {
    const [{ arb, items }, allCases] = await Promise.all([loadArb(id), listCases(ctx.officeId)]);
    return (
      <ArbView
        c={c}
        a={arb ?? { ...ARB_DEFAULT, case_id: id }}
        items={items}
        members={members}
        notes={notes}
        refs={refs}
        prefix={settings.refPrefix}
        office={office}
        canWrite={ctx.role !== "viewer" && !!arb}
        canAssign={(ctx.role === "admin" || ctx.role === "manager") && !!arb}
        isExpert={ctx.role === "admin"}
        allCases={allCases}
      />
    );
  }
  const supabase = await createClient();
  const { data: snoozes } = await supabase.from("alert_snoozes").select("case_id, alert_key, until").eq("case_id", id);
  // the alerts follow the letters that wait for a reply; the procedures, report and bundle read the questions letters
  const alerts = caseAlerts(c, letters.filter(needsReply), snoozes ?? []).sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
  return (
    <CaseView
      officeId={ctx.officeId}
      c={c}
      members={members}
      notes={notes}
      letters={letters.filter(isQuestions)}
      corr={letters}
      alerts={alerts}
      office={office}
      procRows={procRows}
      bundle={bundle}
      refs={refs}
      settings={{ refPrefix: settings.refPrefix, qTemplates: settings.qTemplates, defaultReplyDays: settings.defaultReplyDays }}
      canWrite={ctx.role !== "viewer"}
      canAssign={ctx.role === "admin" || ctx.role === "manager"}
      isExpert={ctx.role === "admin"}
    />
  );
}
