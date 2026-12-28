using System.Net;
using System.Text;
using System.Text.Json;
using JobTracker.Api.Dtos;
using JobTracker.Api.Models;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Xunit;

namespace JobTracker.Api.Tests;

public class HardeningTests
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new NameOnlyEnumConverter() }
    };

    [Theory]
    [InlineData("http://localhost/health/live", HttpStatusCode.OK)]
    [InlineData("http://127.0.0.1/health/live", HttpStatusCode.OK)]
    [InlineData("http://job-tracker-2fqb.onrender.com/health/live", HttpStatusCode.OK)]
    [InlineData("http://somewhere-else.example/health/live", HttpStatusCode.BadRequest)]
    public async Task Only_the_expected_host_names_are_served(string url, HttpStatusCode expected)
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(url);

        Assert.Equal(expected, response.StatusCode);
    }

    [Theory]
    [InlineData("/health/live")]
    [InlineData("/auth/me")]
    public async Task Replies_are_not_to_be_cached_or_type_guessed(string path)
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, path);
        request.Headers.Add(TestAuthHandler.UserHeader, "7");

        using var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(response.Headers.CacheControl?.NoStore);
        Assert.Equal("nosniff", Assert.Single(response.Headers.GetValues("X-Content-Type-Options")));
    }

    // The body is refused before the handler runs, so none of these requests reaches the database.
    [Theory]
    [InlineData("/job-applications", """{"company":"Acme","roleTitle":"Engineer","status":99,"dateApplied":"2027-01-05"}""")]
    [InlineData("/job-applications", """{"company":"Acme","roleTitle":"Engineer","status":"99","dateApplied":"2027-01-05"}""")]
    [InlineData("/job-applications", """{"company":"Acme","roleTitle":"Engineer","status":"Applied, Offer","dateApplied":"2027-01-05"}""")]
    [InlineData("/job-applications/1/interview-stages", """{"stageName":"Phone screen","outcome":"Passed, Failed"}""")]
    [InlineData("/job-applications/1/documents", """{"type":1,"label":"Version 1"}""")]
    public async Task An_enum_value_that_is_not_one_name_is_rejected(string path, string body)
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Post, path)
        {
            Content = new StringContent(body, Encoding.UTF8, "application/json")
        };
        request.Headers.Add(TestAuthHandler.UserHeader, "7");

        using var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public void A_name_is_still_accepted_in_any_letter_case()
    {
        Assert.Equal(ApplicationStatus.Applied, JsonSerializer.Deserialize<ApplicationStatus>("\"applied\"", Json));
        Assert.Equal("\"Applied\"", JsonSerializer.Serialize(ApplicationStatus.Applied, Json));
    }

    [Fact]
    public void A_bad_value_that_is_already_stored_can_still_be_read()
    {
        Assert.Equal("\"99\"", JsonSerializer.Serialize((ApplicationStatus)99, Json));
    }

    // The test server does not enforce Kestrel's limits, so this checks the setting itself.
    [Fact]
    public void Request_bodies_are_capped_at_64_KB()
    {
        using var factory = new ApiFactory();

        var kestrel = factory.Services.GetRequiredService<IOptions<KestrelServerOptions>>().Value;

        Assert.Equal(64L * 1024, kestrel.Limits.MaxRequestBodySize);
    }
}
