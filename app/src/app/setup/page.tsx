import { getProfile } from "@/lib/profile";
import SetupChat from "@/components/SetupChat";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const profile = await getProfile();
  return <SetupChat configured={profile.configured} />;
}
