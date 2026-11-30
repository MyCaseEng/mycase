import { redirect } from "next/navigation";

// The team now lives in the settings; old links still land there
export default function TeamPage() {
  redirect("/settings?tab=team");
}
