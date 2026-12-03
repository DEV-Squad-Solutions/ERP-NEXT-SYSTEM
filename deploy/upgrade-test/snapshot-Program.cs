using Microsoft.Data.SqlClient;
using System.Text.Json;
var cs = $"Server=127.0.0.1,1433;Database={(args[0]=="sql"?"master":args[0])};User Id=sa;Password={File.ReadAllText("/home/sandbox/mssql/sa.txt").Trim()};Encrypt=True;TrustServerCertificate=True;";
using var c = new SqlConnection(cs); c.Open();
if (args[0] == "sql") { using var x = new SqlCommand(args[1], c); x.CommandTimeout = 300; using var rr = x.ExecuteReader(); do { while (rr.Read()) { var l = new List<string>(); for (int i = 0; i < rr.FieldCount; i++) l.Add(rr[i].ToString()!); Console.WriteLine(string.Join(" | ", l)); } } while (rr.NextResult()); return; }
var result = new SortedDictionary<string, object>();
var tables = new List<string>();
using (var cmd = new SqlCommand("select name from sys.tables where schema_id=1 and name<>'__EFMigrationsHistory' order by name", c))
using (var r = cmd.ExecuteReader()) while (r.Read()) tables.Add(r.GetString(0));
foreach (var t in tables) {
  var info = new SortedDictionary<string, object>();
  using (var cmd = new SqlCommand($"select count_big(*) from [{t}]", c)) info["rows"] = (long)cmd.ExecuteScalar()!;
  var cols = new List<string>();
  using (var cmd = new SqlCommand($"select c.name from sys.columns c join sys.types ty on ty.user_type_id=c.user_type_id where c.object_id=object_id('[{t}]') and ty.name in ('decimal','numeric','money','float') order by c.name", c))
  using (var r = cmd.ExecuteReader()) while (r.Read()) cols.Add(r.GetString(0));
  foreach (var col in cols) using (var cmd = new SqlCommand($"select cast(isnull(sum(cast([{col}] as decimal(38,6))),0) as varchar(60)) from [{t}]", c)) info["sum:" + col] = (string)cmd.ExecuteScalar()!;
  result[t] = info;
}
using (var cmd = new SqlCommand("select MigrationId from __EFMigrationsHistory order by 1", c)) { var l = new List<string>(); using var r = cmd.ExecuteReader(); while (r.Read()) l.Add(r.GetString(0)); result["_migrations"] = l; }
Console.WriteLine(JsonSerializer.Serialize(result, new JsonSerializerOptions { WriteIndented = true }));
