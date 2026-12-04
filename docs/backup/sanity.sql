-- Open the restored copy and look at it. Run after the restore.
SET NOCOUNT ON;

-- 1. The tables that matter most, with their row counts.
SELECT 'Companies' AS entity, COUNT_BIG(*) AS rows FROM dbo.Companies
UNION ALL SELECT 'Items', COUNT_BIG(*) FROM dbo.Items
UNION ALL SELECT 'BusinessPartners', COUNT_BIG(*) FROM dbo.BusinessPartners
UNION ALL SELECT 'ItemStoreBalances', COUNT_BIG(*) FROM dbo.ItemStoreBalances
UNION ALL SELECT 'Invoices', COUNT_BIG(*) FROM dbo.Invoices
UNION ALL SELECT 'ItemMovements', COUNT_BIG(*) FROM dbo.ItemMovements
UNION ALL SELECT 'JournalEntries', COUNT_BIG(*) FROM dbo.JournalEntries
UNION ALL SELECT 'JournalEntryLines', COUNT_BIG(*) FROM dbo.JournalEntryLines
UNION ALL SELECT 'CashVouchers', COUNT_BIG(*) FROM dbo.CashVouchers
UNION ALL SELECT 'Users', COUNT_BIG(*) FROM dbo.AspNetUsers;

-- 2. The newest rows in the biggest tables: if the restore is complete these
--    match what the live system shows for the same instant.
SELECT TOP (5) Id, CreatedAt FROM dbo.Invoices ORDER BY Id DESC;
SELECT TOP (5) Id, CreatedAt FROM dbo.ItemMovements ORDER BY Id DESC;
SELECT TOP (5) Id, CreatedAt FROM dbo.JournalEntries ORDER BY Id DESC;

-- 3. Fiscal years and their state: a restore that loses a year shows up here.
SELECT Id, Name, StartDate, EndDate, IsClosed FROM dbo.FiscalYears ORDER BY StartDate;

-- 4. Any row pointing at a parent that is not there (should return 0 rows).
SELECT COUNT(*) AS orphan_invoice_lines
FROM dbo.InvoiceLines l
LEFT JOIN dbo.Invoices i ON i.Id = l.InvoiceId
WHERE i.Id IS NULL;
