import { getMe, getOvertimeSettings, getShiftPoolSettings } from "@/lib/api-server";
import OvertimeSettingsForm from "@/components/settings/OvertimeSettingsForm";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Ayarlar | Shiftle",
};

export default async function SettingsPage() {
  const [settings, pool, me] = await Promise.all([
    getOvertimeSettings(),
    getShiftPoolSettings(),
    getMe(),
  ]);

  return (
    <OvertimeSettingsForm
      initialSettings={settings}
      poolMode={pool.approvalMode}
      canEditPool={me.roles.includes("Owner")}
    />
  );
}
