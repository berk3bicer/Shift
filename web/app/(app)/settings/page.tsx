import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { can } from "@/lib/roles";
import { getClockRule, getDailyWork, getLaborCheckSettings, getPublishReminder, getPulseSettings, getMe, getOvertimeSettings, getPayVisibility, getShiftPoolSettings } from "@/lib/api-server";
import OvertimeSettingsForm from "@/components/settings/OvertimeSettingsForm";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Ayarlar | Shiftle",
};

export default async function SettingsPage() {
  await requireAccess(Permission.Schedule | Permission.TimeClock | Permission.ClockSettings | Permission.Pay | Permission.Reports);
  const [settings, pool, laborCheck, reminder, pulse, pay, me, rule] = await Promise.all([
    getOvertimeSettings(),
    getShiftPoolSettings(),
    getLaborCheckSettings(),
    getPublishReminder(),
    getPulseSettings(),
    getPayVisibility(),
    getMe(),
    getClockRule(),
  ]);
  const dailyWork = me.roles.includes("Owner") ? await getDailyWork().catch(() => null) : null;

  return (
    <OvertimeSettingsForm
      initialSettings={settings}
      laborCheck={laborCheck}
      reminderDays={reminder.days}
      pulse={pulse}
      showPay={pay.showPayToStaff}
      poolMode={pool.approvalMode}
      canEditPool={me.roles.includes("Owner")}
      canEditClock={can(me, Permission.ClockSettings)}
      breakTypes={rule.breakTypes}
      dailyWork={dailyWork}
    />
  );
}
