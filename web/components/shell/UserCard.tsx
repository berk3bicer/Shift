import { Avatar } from "@/components/ui/Avatar";
import LogoutButton from "@/components/LogoutButton";

// Kenar menünün altındaki kullanıcı satırı: avatar + ad + rol + çıkış.
export function UserCard({ name, role }: { name: string; role: string }) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5">
      <Avatar name={name} size="md" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-sm font-medium text-ink">{name}</p>
        <p className="truncate text-xs text-muted">{role}</p>
      </div>
      <LogoutButton />
    </div>
  );
}
