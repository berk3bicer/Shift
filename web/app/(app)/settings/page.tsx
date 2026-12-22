import { getLaborCheckSettings, getPublishReminder, getPulseSettings, getMe, getOvertimeSettings, getShiftPoolSettings } from "@/lib/api-server";
import OvertimeSettingsForm from "@/components/settings/OvertimeSettingsForm";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Ayarlar | Shiftle",
};

export default async function SettingsPage() {
  const [settings, pool, laborCheck, reminder, pulse, me] = await Promise.all([
    getOvertimeSettings(),
    getShiftPoolSettings(),
    getLaborCheckSettings(),
    getPublishReminder(),
    getPulseSettings(),
    getMe(),
  ]);

  return (
    <OvertimeSettingsForm
      initialSettings={settings}
      laborCheck={laborCheck}
      reminderDays={reminder.days}
      pulse={pulse}
      poolMode={pool.approvalMode}
      canEditPool={me.roles.includes("Owner")}
    />
  );
}
