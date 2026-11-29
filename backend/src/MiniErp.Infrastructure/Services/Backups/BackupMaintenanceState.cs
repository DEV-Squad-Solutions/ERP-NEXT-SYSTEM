using MiniErp.Application.Features.Backups;

namespace MiniErp.Infrastructure.Services.Backups;

public sealed class BackupMaintenanceState : IBackupMaintenanceState
{
    private int _restoring;

    public bool IsRestoring => Volatile.Read(ref _restoring) == 1;

    private readonly SemaphoreSlim _op = new(1, 1);

    public IDisposable? TryBeginOperation() => _op.Wait(0) ? new OpReleaser(_op) : null;

    private sealed class OpReleaser(SemaphoreSlim s) : IDisposable
    {
        private int _done;
        public void Dispose() { if (Interlocked.Exchange(ref _done, 1) == 0) s.Release(); }
    }

    public IDisposable BeginRestore()
    {
        if (Interlocked.CompareExchange(ref _restoring, 1, 0) != 0)
            throw new InvalidOperationException("A restore is already running.");
        return new Releaser(this);
    }

    private sealed class Releaser(BackupMaintenanceState s) : IDisposable
    {
        private int _done;
        public void Dispose()
        {
            if (Interlocked.Exchange(ref _done, 1) == 0) Volatile.Write(ref s._restoring, 0);
        }
    }
}
