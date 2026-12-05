using Microsoft.Extensions.Configuration;
using MiniErp.Infrastructure.Services.Setup;

namespace MiniErp.Tests.Authorization;

public sealed class SetupTokenPolicyTests
{
    private static IConfiguration Config(params (string Key, string? Value)[] values) =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(values.Select(v => new KeyValuePair<string, string?>(v.Key, v.Value)))
            .Build();

    [Fact]
    public void Production_WithoutConfiguredToken_RequiresGeneratedToken()
    {
        var config = Config(("ASPNETCORE_ENVIRONMENT", "Production"), ("Setup:Token", ""));

        var token = SetupTokenPolicy.ExpectedToken(config);

        Assert.True(SetupTokenPolicy.UsesGeneratedToken(config));
        Assert.False(string.IsNullOrWhiteSpace(token));
        Assert.Equal(32, token!.Length);
        Assert.Equal(token, SetupTokenPolicy.ExpectedToken(config));
    }

    [Fact]
    public void ConfiguredToken_AlwaysWins()
    {
        var config = Config(("ASPNETCORE_ENVIRONMENT", "Production"), ("Setup:Token", "my-own-token"));

        Assert.Equal("my-own-token", SetupTokenPolicy.ExpectedToken(config));
        Assert.False(SetupTokenPolicy.UsesGeneratedToken(config));
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Testing")]
    [InlineData(null)]
    public void EveryEnvironment_GetsItsOwnToken(string? environment)
    {
        var config = Config(("ASPNETCORE_ENVIRONMENT", environment), ("Setup:TokenFile", TempFile()));

        // The server makes its own token, so the gate stays closed without anyone configuring one.
        var token = SetupTokenPolicy.ExpectedToken(config);

        Assert.True(SetupTokenPolicy.UsesGeneratedToken(config));
        Assert.False(string.IsNullOrWhiteSpace(token));
        Assert.Equal(token, SetupTokenPolicy.ExpectedToken(config));
        Assert.Equal(SetupTokenPolicy.GeneratedSource, SetupTokenPolicy.TokenSource(config));
    }

    [Fact]
    public void ConfiguredToken_ReportsConfiguredSource()
    {
        var config = Config(("Setup:Token", "my-own-token"));

        Assert.Equal(SetupTokenPolicy.ConfiguredSource, SetupTokenPolicy.TokenSource(config));
    }

    /// <summary>
    /// The status endpoint is anonymous, so the token value must never travel in
    /// its response. The response only says where the operator can find it.
    /// </summary>
    [Fact]
    public void StatusResponse_NeverCarriesTheToken()
    {
        var config = Config(("Setup:TokenFile", TempFile()));
        var token = SetupTokenPolicy.ExpectedToken(config)!;

        var response = new MiniErp.Application.Features.Setup.SetupStatusResponse(
            RequiresSetup: true,
            TokenRequired: true,
            TokenSource: SetupTokenPolicy.TokenSource(config));

        var json = System.Text.Json.JsonSerializer.Serialize(response);

        Assert.DoesNotContain(token, json);
        Assert.DoesNotContain("SetupToken", json, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("generated", json);
        Assert.False(typeof(MiniErp.Application.Features.Setup.SetupStatusResponse)
            .GetProperties()
            .Any(p => p.Name.Contains("Token") && p.Name != "TokenRequired" && p.Name != "TokenSource"));
    }

    private static string TempFile() =>
        Path.Combine(Path.GetTempPath(), $"setup-token-{Guid.NewGuid():N}");
}
