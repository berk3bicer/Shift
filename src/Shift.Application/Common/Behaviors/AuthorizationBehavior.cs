using MediatR;
using Shift.Application.Common.Authorization;

namespace Shift.Application.Common.Behaviors;

// Her istek handler'a varmadan yetki tablosundan (AccessPolicy) geçer.
public class AuthorizationBehavior<TRequest, TResponse> : IPipelineBehavior<TRequest, TResponse>
    where TRequest : notnull
{
    private readonly AccessPolicy _policy;

    public AuthorizationBehavior(AccessPolicy policy) => _policy = policy;

    public async Task<TResponse> Handle(TRequest request, RequestHandlerDelegate<TResponse> next, CancellationToken ct)
    {
        await _policy.CheckAsync(request, ct);
        return await next();
    }
}
