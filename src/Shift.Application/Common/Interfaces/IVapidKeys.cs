namespace Shift.Application.Common.Interfaces;

// Web push (VAPID) anahtarları. Public key tarayıcıya verilir; private key sunucuda kalır.
public interface IVapidKeys
{
    string PublicKey { get; }
}
