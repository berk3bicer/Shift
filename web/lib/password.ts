// Yeni şifre kuralı: kayıt, davet ve sıfırlamada aynı. API'deki aynı sınır: PasswordRules.cs.
export const MIN_PASSWORD = 8;
export const PASSWORD_HINT = `En az ${MIN_PASSWORD} karakter.`;
export const PASSWORD_SHORT = `Şifre en az ${MIN_PASSWORD} karakter olmalı.`;
