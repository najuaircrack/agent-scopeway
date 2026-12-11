#nullable enable
using System;
using System.Threading;
using System.Threading.Tasks;

namespace Scopeway.Examples;

public sealed record AccountStatus(string AccountId, bool Active);

public interface IAccountRepository
{
    Task<AccountStatus?> FindAsync(string accountId, CancellationToken cancellationToken);
}

public sealed class AccountLookupService(IAccountRepository repository)
{
    private readonly IAccountRepository _repository =
        repository ?? throw new ArgumentNullException(nameof(repository));

    public async Task<AccountStatus?> GetActiveAsync(string accountId, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(accountId);
        cancellationToken.ThrowIfCancellationRequested();

        var status = await _repository.FindAsync(accountId.Trim(), cancellationToken).ConfigureAwait(false);
        return status is { Active: true } ? status : null;
    }
}
