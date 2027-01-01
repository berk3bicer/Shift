using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;

namespace Shift.API;

// Yönetim girişinin ikinci adımı: doğrulama uygulamalarının (Google Authenticator, Apple Parolalar…)
// ürettiği 6 haneli, 30 saniyelik kod (RFC 6238).
public static class Totp
{
    private const string Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    private const int StepSeconds = 30;
    private static readonly ConcurrentDictionary<string, long> Used = new();

    public static string NewSecret()
    {
        var bytes = RandomNumberGenerator.GetBytes(20);
        var text = new StringBuilder();
        for (int i = 0, bits = 0, buffer = 0; i < bytes.Length; i++)
        {
            buffer = (buffer << 8) | bytes[i];
            for (bits += 8; bits >= 5; bits -= 5)
                text.Append(Alphabet[(buffer >> (bits - 5)) & 31]);
        }
        return text.ToString();
    }

    // Geçersiz anahtar null döner.
    public static byte[]? Decode(string secret)
    {
        var bytes = new List<byte>();
        int buffer = 0, bits = 0;
        foreach (var c in secret.Replace(" ", "").TrimEnd('=').ToUpperInvariant())
        {
            var value = Alphabet.IndexOf(c);
            if (value < 0) return null;
            buffer = ((buffer << 5) | value) & 0xFFFFFF;
            if ((bits += 5) >= 8) bytes.Add((byte)(buffer >> (bits -= 8)));
        }
        return bytes.Count >= 10 ? [.. bytes] : null;
    }

    public static string Code(byte[] key, long step)
    {
        Span<byte> message = stackalloc byte[8];
        System.Buffers.Binary.BinaryPrimitives.WriteInt64BigEndian(message, step);
        var hash = HMACSHA1.HashData(key, message);
        var offset = hash[^1] & 15;
        var number = System.Buffers.Binary.BinaryPrimitives.ReadInt32BigEndian(hash.AsSpan(offset)) & int.MaxValue;
        return (number % 1_000_000).ToString("D6");
    }

    // Telefon saati biraz kayık olabilir: önceki ve sonraki 30 saniyenin kodu da geçer.
    // Kabul edilen kod bir daha kullanılamaz (omuz üstünden gören aynı kodla giremesin).
    public static bool Verify(string secret, string? code, DateTimeOffset now)
    {
        if (Decode(secret) is not { } key) return false;
        var typed = Encoding.ASCII.GetBytes((code ?? "").Replace(" ", ""));
        var current = now.ToUnixTimeSeconds() / StepSeconds;
        for (var step = current - 1; step <= current + 1; step++)
        {
            if (!CryptographicOperations.FixedTimeEquals(typed, Encoding.ASCII.GetBytes(Code(key, step)))) continue;
            lock (Used)
            {
                if (Used.TryGetValue(secret, out var last) && step <= last) return false;
                Used[secret] = step;
                return true;
            }
        }
        return false;
    }
}
