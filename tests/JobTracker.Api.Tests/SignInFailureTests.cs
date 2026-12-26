using System.Net;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Xunit;

namespace JobTracker.Api.Tests;

// A failed sign-in must end back on the app with a short code, without repeating anything the request
// or the provider said. None of these paths reaches the network or the database.
public sealed class SignInFailureTests
{
    private const string Origin = "https://app.example.test";
    private const string Marker = "marker-provider-text";

    private static ApiFactory NewFactory() =>
        new(extraSettings: new Dictionary<string, string?> { ["PublicOrigin"] = Origin });

    private static HttpClient NewClient(WebApplicationFactory<Program> factory) =>
        factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false,
            HandleCookies = false,
        });

    private static Task<HttpResponseMessage> Callback(HttpClient client, string provider, string query, string? cookie)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, $"/auth/{provider}/callback?{query}");
        if (cookie is not null)
        {
            request.Headers.Add("Cookie", cookie);
        }

        return client.SendAsync(request);
    }

    // A real GitHub sign-in start needs no network. It returns the cookie and state the callback expects.
    private static async Task<(string Cookie, string State)> StartGitHubSignIn(HttpClient client)
    {
        var login = await client.GetAsync("/auth/github/login");
        var cookie = login.Headers.GetValues("Set-Cookie")
            .Single(value => value.StartsWith("github_oauth_correlation=", StringComparison.Ordinal))
            .Split(';')[0];
        var state = QueryHelpers.ParseQuery(login.Headers.Location!.Query)["state"].ToString();
        return (cookie, state);
    }

    private static void AssertSentBack(HttpResponseMessage response, string code)
    {
        Assert.Equal(HttpStatusCode.Redirect, response.StatusCode);
        Assert.Equal($"{Origin}/?authError={code}", response.Headers.Location?.OriginalString);
    }

    private static List<string> SignInLog(ApiFactory factory) =>
        factory.Logs.Messages
            .Where(line => line.StartsWith("[JobTracker.Api.SignIn]", StringComparison.Ordinal))
            .ToList();

    [Theory]
    [InlineData("google", null)]
    [InlineData("github", null)]
    [InlineData("google", "google_oauth_correlation=not-a-real-cookie")]
    [InlineData("github", "github_oauth_correlation=not-a-real-cookie")]
    public async Task A_missing_or_unreadable_login_cookie_is_reported_as_expired(string provider, string? cookie)
    {
        using var factory = NewFactory();
        using var client = NewClient(factory);

        var response = await Callback(client, provider, "code=abc&state=xyz", cookie);

        AssertSentBack(response, "expired");
    }

    [Theory]
    [InlineData("code=abc&state=wrong", "failed")]
    [InlineData("state={state}", "failed")]
    [InlineData("error=access_denied&state={state}", "cancelled")]
    [InlineData("error=" + Marker + "&error_description=" + Marker + "&state={state}", "failed")]
    public async Task A_bad_callback_gets_a_fixed_code_and_repeats_nothing_from_the_request(string query, string code)
    {
        using var factory = NewFactory();
        using var client = NewClient(factory);
        var (cookie, state) = await StartGitHubSignIn(client);

        var response = await Callback(client, "github", query.Replace("{state}", state), cookie);

        AssertSentBack(response, code);
        var logged = Assert.Single(SignInLog(factory));
        Assert.Contains($"({code})", logged);
        Assert.DoesNotContain(Marker, logged);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task A_token_exchange_that_fails_is_reported_as_failed(bool unreachable)
    {
        var github = new StubHttpMessageHandler
        {
            Responder = _ => unreachable
                ? throw new HttpRequestException("connection refused")
                : new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent("{\"error\":\"bad_verification_code\"}", Encoding.UTF8, "application/json"),
                },
        };
        using var factory = NewFactory();
        using var stubbed = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(
            services => services.AddHttpClient("GitHub").ConfigurePrimaryHttpMessageHandler(() => github)));
        using var client = NewClient(stubbed);
        var (cookie, state) = await StartGitHubSignIn(client);

        var response = await Callback(client, "github", $"code=abc&state={state}", cookie);

        AssertSentBack(response, "failed");
        Assert.Single(github.Calls);
        Assert.Single(SignInLog(factory));
    }

    [Theory]
    [InlineData("{\"error\":\"invalid_grant\",\"error_description\":\"" + Marker + "\"}", "invalid_grant")]
    [InlineData("{\"error\":\"" + Marker + "\"}", "(no error code)")]
    [InlineData("<html>" + Marker + "</html>", "(unreadable body)")]
    public async Task A_refused_google_token_exchange_logs_the_error_code_and_nothing_else(string reply, string logged)
    {
        var google = new StubHttpMessageHandler
        {
            Responder = _ => new HttpResponseMessage(HttpStatusCode.BadRequest)
            {
                Content = new StringContent(reply, Encoding.UTF8, "application/json"),
            },
        };
        // Stands in for Google's discovery document, so that starting a sign-in needs no network.
        var discovery = new OpenIdConnectConfiguration
        {
            AuthorizationEndpoint = "https://provider.example.test/authorize",
            TokenEndpoint = "https://provider.example.test/token",
        };
        using var factory = NewFactory();
        using var stubbed = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
        {
            services.AddSingleton<IConfigurationManager<OpenIdConnectConfiguration>>(
                new StaticConfigurationManager<OpenIdConnectConfiguration>(discovery));
            services.AddHttpClient("Google").ConfigurePrimaryHttpMessageHandler(() => google);
        }));
        using var client = NewClient(stubbed);

        var login = await client.GetAsync("/auth/google/login");
        var cookie = login.Headers.GetValues("Set-Cookie")
            .Single(value => value.StartsWith("google_oauth_correlation=", StringComparison.Ordinal))
            .Split(';')[0];
        var state = QueryHelpers.ParseQuery(login.Headers.Location!.Query)["state"].ToString();

        var response = await Callback(client, "google", $"code=abc&state={state}", cookie);

        AssertSentBack(response, "failed");
        var line = Assert.Single(SignInLog(factory));
        Assert.Contains($"token exchange returned 400 {logged}", line);
        Assert.DoesNotContain(Marker, line);
    }

    [Fact]
    public async Task A_github_sign_in_that_cannot_start_also_ends_back_on_the_app()
    {
        using var factory = NewFactory();
        using var broken = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(
            services => services.AddSingleton<IDataProtectionProvider>(new UnavailableKeys())));
        using var client = NewClient(broken);

        var response = await client.GetAsync("/auth/github/login");

        AssertSentBack(response, "failed");
    }

    // What an unreadable key ring looks like to the sign-in code: a protector can still be created, and
    // the first attempt to use it fails.
    private sealed class UnavailableKeys : IDataProtector
    {
        public IDataProtector CreateProtector(string purpose) => this;

        public byte[] Protect(byte[] plaintext) => throw new CryptographicException("The key ring cannot be read.");

        public byte[] Unprotect(byte[] protectedData) => throw new CryptographicException("The key ring cannot be read.");
    }
}
