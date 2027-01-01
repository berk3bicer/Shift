import { cookies } from "next/headers";
import { SCREEN_COOKIE_NAME } from "@/lib/screen-cookie";
import LoginForm from "./LoginForm";

export const metadata = { title: "Giriş yap | Shiftle" };

// ?ekran=kapat: şube ekranındaki "Ekranı kapat"tan gelindi, girişten sonra oraya dönülür.
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ ekran?: string }> }) {
  const [{ ekran }, store] = await Promise.all([searchParams, cookies()]);
  const isScreen = store.has(SCREEN_COOKIE_NAME);
  return <LoginForm isScreen={isScreen} closingScreen={isScreen && ekran === "kapat"} />;
}
