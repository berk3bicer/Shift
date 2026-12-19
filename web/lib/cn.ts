// Sınıf birleştirici (bağımlılıksız). Not: tailwind-merge YOK — çakışan utility'leri
// className ile ezmeye çalışma (ör. bileşenin px-3'ünü px-6 ile); bileşenin size/variant
// prop'larını kullan. className yalnız çakışmayan ekler içindir (w-full, mt-4…).
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
