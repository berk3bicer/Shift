import { Avatar } from "@/components/ui/Avatar";
import LogoutButton from "@/components/LogoutButton";
import { ChangePasswordButton } from "@/components/ChangePasswordButton";

// Menünün altındaki kullanıcı satırı: avatar + ad + rol + şifre + çıkış.
export function UserCard({ name, role }: { name: string; role: string }) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 rail:flex-col rail:gap-1 rail:px-0" title={name}>
      <Avatar name={name} size="md" />
      <div className="min-w-0 flex-1 leading-tight rail:hidden">
        <p className="truncate text-sm font-medium text-ink">{name}</p>
        <p className="truncate text-xs text-muted">{role}</p>
      </div>
      <ChangePasswordButton />
      <LogoutButton />
    </div>
  );
}
