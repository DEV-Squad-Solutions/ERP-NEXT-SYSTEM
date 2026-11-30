using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using MiniErp.Domain.Entities.Backups;

namespace MiniErp.Infrastructure.Persistence.Configurations;

public sealed class BackupSettingsConfiguration : IEntityTypeConfiguration<BackupSettings>
{
    public void Configure(EntityTypeBuilder<BackupSettings> b)
    {
        b.ToTable("BackupSettings");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.TimeZoneId).HasMaxLength(100).IsRequired();
        b.Property(x => x.UpdatedBy).HasMaxLength(300);
    }
}

public sealed class BackupRecordConfiguration : IEntityTypeConfiguration<BackupRecord>
{
    public void Configure(EntityTypeBuilder<BackupRecord> b)
    {
        b.ToTable("BackupRecords");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.DatabaseName).HasMaxLength(128).IsRequired();
        b.Property(x => x.FiscalYear).HasMaxLength(200);
        b.Property(x => x.FileName).HasMaxLength(260).IsRequired();
        b.Property(x => x.LocalRelativePath).HasMaxLength(500);
        b.Property(x => x.Sha256).HasMaxLength(64);
        b.Property(x => x.Md5).HasMaxLength(32);
        b.Property(x => x.EncryptionKeyId).HasMaxLength(32);
        b.Property(x => x.GoogleDriveFileId).HasMaxLength(200);
        b.Property(x => x.ErrorDetails).HasMaxLength(2000);
        b.Property(x => x.CreatedBy).HasMaxLength(300).IsRequired();
        b.HasIndex(x => x.CreatedAtUtc);
        // One scheduled occurrence can only ever create one backup, even with several app instances.
        b.HasIndex(x => x.ScheduledForUtc).IsUnique().HasFilter("[ScheduledForUtc] IS NOT NULL");
    }
}

public sealed class BackupRestoreOperationConfiguration : IEntityTypeConfiguration<BackupRestoreOperation>
{
    public void Configure(EntityTypeBuilder<BackupRestoreOperation> b)
    {
        b.ToTable("BackupRestoreOperations");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.TargetDatabase).HasMaxLength(128).IsRequired();
        b.Property(x => x.RequestedBy).HasMaxLength(300).IsRequired();
        b.Property(x => x.Details).HasMaxLength(2000);
        b.HasIndex(x => x.BackupId);
    }
}

public sealed class BackupAuditEntryConfiguration : IEntityTypeConfiguration<BackupAuditEntry>
{
    public void Configure(EntityTypeBuilder<BackupAuditEntry> b)
    {
        b.ToTable("BackupAuditEntries");
        b.HasKey(x => x.Id);
        b.Property(x => x.UserName).HasMaxLength(300).IsRequired();
        b.Property(x => x.Action).HasMaxLength(50).IsRequired();
        b.Property(x => x.Details).HasMaxLength(2000);
        b.HasIndex(x => x.OccurredOnUtc);
        b.HasIndex(x => x.BackupId);
    }
}

public sealed class StorageDestinationConfiguration : IEntityTypeConfiguration<StorageDestination>
{
    public void Configure(EntityTypeBuilder<StorageDestination> b)
    {
        b.ToTable("BackupStorageDestinations");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.DisplayName).HasMaxLength(200).IsRequired();
        b.Property(x => x.Path).HasMaxLength(500).IsRequired();
        b.Property(x => x.CredentialRef).HasMaxLength(200);
        b.Property(x => x.LastError).HasMaxLength(1000);
        b.HasIndex(x => x.DisplayName).IsUnique();
    }
}

public sealed class BackupCopyConfiguration : IEntityTypeConfiguration<BackupCopy>
{
    public void Configure(EntityTypeBuilder<BackupCopy> b)
    {
        b.ToTable("BackupCopies");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.Location).HasMaxLength(500);
        b.Property(x => x.LastError).HasMaxLength(1000);
        b.HasIndex(x => new { x.BackupId, x.StorageDestinationId }).IsUnique();
    }
}

public sealed class BackupGoogleConnectionConfiguration : IEntityTypeConfiguration<BackupGoogleConnection>
{
    public void Configure(EntityTypeBuilder<BackupGoogleConnection> b)
    {
        b.ToTable("BackupGoogleConnections");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.ClientId).HasMaxLength(300);
        b.Property(x => x.ProtectedClientSecret).HasMaxLength(2000);
        b.Property(x => x.ProtectedRefreshToken).HasMaxLength(4000);
        b.Property(x => x.FolderId).HasMaxLength(200);
        b.Property(x => x.AccountEmail).HasMaxLength(320);
        b.Property(x => x.PendingState).HasMaxLength(100);
        b.Property(x => x.PendingReturnUrl).HasMaxLength(1000);
    }
}

public sealed class BackupEncryptionKeyConfiguration : IEntityTypeConfiguration<BackupEncryptionKey>
{
    public void Configure(EntityTypeBuilder<BackupEncryptionKey> b)
    {
        b.ToTable("BackupEncryptionKeys");
        b.HasKey(x => x.Id);
        b.Property(x => x.KeyId).HasMaxLength(40).IsRequired();
        b.HasIndex(x => x.KeyId).IsUnique();
        b.Property(x => x.ProtectedKey).HasMaxLength(2000).IsRequired();
        b.Property(x => x.CreatedBy).HasMaxLength(200);
    }
}
