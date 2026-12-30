namespace Shift.Application.Common.Exceptions;

// Oturum içinde yanlış şifre: 400 döner (panel 401'i oturum bitti sayar), deneme sınırı yine sayar.
public class WrongPasswordException() : InvalidOperationException("Şifren yanlış.");
