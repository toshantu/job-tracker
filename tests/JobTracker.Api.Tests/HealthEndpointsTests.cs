using System.Globalization;
using System.Net;
using System.Text.Json;
using Xunit;

namespace JobTracker.Api.Tests;

public class HealthEndpointsTests
{
    private const int AdminUserId = 42;
    private const int OtherUserId = 7;

    // User 42 is the only admin. The tests have no database: the connection string points at a closed port.
    private static ApiFactory NewFactory() => new(extraSettings: new Dictionary<string, string?>
    {
        ["Authorization:AdminUserIds:0"] = AdminUserId.ToString(CultureInfo.InvariantCulture)
    });

    private static async Task<HttpResponseMessage> GetAsync(HttpClient client, string path, int? userId)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, path);

        if (userId is { } id)
        {
            request.Headers.Add(TestAuthHandler.UserHeader, id.ToString(CultureInfo.InvariantCulture));
        }

        return await client.SendAsync(request);
    }

    [Fact]
    public async Task Live_answers_200_to_anonymous_callers_even_without_a_database()
    {
        using var factory = NewFactory();
        using var client = factory.CreateClient();

        using var response = await GetAsync(client, "/health/live", null);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("live", json.RootElement.GetProperty("status").GetString());
    }

    [Fact]
    public async Task Db_answers_401_to_anonymous_callers()
    {
        using var factory = NewFactory();
        using var client = factory.CreateClient();

        using var response = await GetAsync(client, "/health/db", null);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Db_answers_403_to_signed_in_users_who_are_not_admins()
    {
        using var factory = NewFactory();
        using var client = factory.CreateClient();

        using var response = await GetAsync(client, "/health/db", OtherUserId);

        // A 500 here would mean the handler ran and tried the database.
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Db_lets_an_admin_through_to_the_database_check()
    {
        using var factory = NewFactory();
        using var client = factory.CreateClient();

        using var response = await GetAsync(client, "/health/db", AdminUserId);

        // The handler ran. The test host has no database, so it reports the failure as a problem:
        // a 500, not a 401 or 403. A 200 "connected" would need a reachable database.
        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("Cannot reach the database", json.RootElement.GetProperty("detail").GetString());
    }
}
