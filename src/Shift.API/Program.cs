using Shift.Infrastructure;
using Shift.Application;
using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.IdentityModel.Tokens;
using Scalar.AspNetCore;
using Shift.API;
using Shift.API.RateLimiting;

// `dotnet run --project src/Shift.API -- yonetim-sifresi`: Admin:PasswordHash değerini üretir.
if (args is ["yonetim-sifresi"]) return AdminAuth.PrintHash();

var builder = WebApplication.CreateBuilder(args);

if (!builder.Environment.IsDevelopment())
    Shift.API.ProductionConfigGuard.EnsureReady(builder.Configuration);

// Add services to the container.
// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi();

builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddHostedService<Shift.API.Background.ReminderWorker>(); // zamana bağlı otomatik bildirimler
builder.Services.AddHostedService<Shift.API.Background.PushWorker>(); // bildirim → cihaz push
builder.Services.AddApplication();
builder.Services.AddControllers();
builder.Services.AddHealthChecks().AddCheck<Shift.API.DatabaseHealthCheck>("veritabani", timeout: TimeSpan.FromSeconds(5));

// FE kök adresi — davet/şifre-sıfırlama e-postalarındaki linkler bunun altına kurulur.
builder.Services.AddSingleton(new Shift.Application.Common.AppUrlOptions(
    builder.Configuration["App:BaseUrl"] ?? "http://localhost:3000"));

var jwt = builder.Configuration.GetSection("Jwt");
builder.Services.AddScoped<Microsoft.AspNetCore.Authentication.IClaimsTransformation, Shift.API.CurrentRoleClaims>();
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwt["Issuer"],
            ValidAudience = jwt["Audience"],
            IssuerSigningKey = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(jwt["Key"]!))
        };
    })
    // Kurucunun yönetim ekranı: ayrı imza ve ayrı hedef kitle, iki oturum birbirinin yerine geçmez.
    .AddJwtBearer(AdminAuth.Scheme, options =>
        options.TokenValidationParameters = AdminAuth.Validation(builder.Configuration));

builder.Services.AddExceptionHandler<Shift.API.Middleware.GlobalExceptionHandler>();
builder.Services.AddProblemDetails();

// Anonim auth uçlarına IP bazlı rate limit (suistimal/e-posta bombardımanı önleme).
// Partisyon anahtarı IP: e-posta bazlı olsaydı enumeration koruması delinirdi.
// İstekler panel sunucusundan (BFF) gelir; gerçek istemci IP'sini ClientIpResolver bulur.
var bffSecret = builder.Configuration["Bff:SharedSecret"];
builder.Services.AddSingleton(new FailedLoginLimiter(TimeProvider.System));
builder.Services.AddSingleton<FailedLoginLimitFilter>();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy(AuthRateLimitPolicies.AuthStrict, httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            ClientIpResolver.Resolve(httpContext, bffSecret),
            _ => AuthRateLimitPolicies.StrictWindow()));
    options.AddPolicy(AuthRateLimitPolicies.AuthInvite, httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            ClientIpResolver.Resolve(httpContext, bffSecret),
            _ => AuthRateLimitPolicies.InviteWindow()));
    options.AddPolicy(AuthRateLimitPolicies.AuthLogin, httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            ClientIpResolver.Resolve(httpContext, bffSecret),
            _ => AuthRateLimitPolicies.LoginWindow()));
});

var app = builder.Build();

if (!app.Environment.IsDevelopment())
{
    if (string.IsNullOrEmpty(app.Configuration["Push:PrivateKey"]))
        app.Logger.LogWarning("Push:PublicKey / Push:PrivateKey tanımlı değil: her yeni sunucuda telefon bildirimi abonelikleri geçersiz kalır.");
    if (string.IsNullOrEmpty(app.Configuration["Email:Host"]))
        app.Logger.LogWarning("Email:Host tanımlı değil: davet ve şifre e-postaları gönderilmez, yalnız günlüğe yazılır.");
    if (string.IsNullOrEmpty(app.Configuration["Admin:PasswordHash"]))
        app.Logger.LogWarning("Admin:Email / Admin:PasswordHash tanımlı değil: yönetim ekranına girilemez, süre ve ödeme işlenemez.");
    if (string.IsNullOrEmpty(app.Configuration["Billing:ContactEmail"]) && string.IsNullOrEmpty(app.Configuration["Billing:ContactPhone"]))
        app.Logger.LogWarning("Billing:ContactEmail / Billing:ContactPhone tanımlı değil: sahip aboneliği nasıl başlatacağını göremez.");
}

app.UseExceptionHandler();

app.UseRateLimiter(); // auth'tan ÖNCE: limit anonim istekleri de saymalı

app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapHealthChecks("/health"); // oturumsuz; gövdede yalnız Healthy/Unhealthy yazar

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.UseHttpsRedirection();

app.Run();
return 0;

