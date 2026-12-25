using System.Globalization;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using JobTracker.Api.Dtos;
using Xunit;

namespace JobTracker.Api.Tests;

public class RequestRuleTests
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    private const string StageJson =
        """{"stageName":"Phone screen","scheduledAt":"2027-01-05T10:00:00+05:30","outcome":"Pending","notes":null}""";

    private static readonly DateTimeOffset SameInstantInUtc = new(2027, 1, 5, 4, 30, 0, TimeSpan.Zero);

    // Validation runs before the handler, so none of these requests reaches the database.
    [Theory]
    [InlineData("POST", "/job-applications", """{"company":"Acme","roleTitle":"Engineer","status":"Applied","dateApplied":"2027-01-05"}""")]
    [InlineData("PUT", "/job-applications/1", """{"company":"Acme","roleTitle":"Engineer","status":"Applied","dateApplied":"2027-01-05"}""")]
    [InlineData("POST", "/job-applications/1/interview-stages", """{"stageName":"Phone screen","outcome":"Pending"}""")]
    [InlineData("PUT", "/job-applications/1/interview-stages/1", """{"stageName":"Phone screen","outcome":"Pending"}""")]
    [InlineData("POST", "/job-applications/1/documents", """{"type":"Cv","label":"Version 1"}""")]
    [InlineData("PUT", "/job-applications/1/documents/1", """{"type":"Cv","label":"Version 1"}""")]
    public async Task Notes_over_the_limit_are_rejected(string method, string path, string validBody)
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        var notes = new string('n', FieldLimits.NotesChars + 1);
        var body = validBody[..^1] + $",\"notes\":\"{notes}\"}}";
        using var request = new HttpRequestMessage(new HttpMethod(method), path)
        {
            Content = new StringContent(body, Encoding.UTF8, "application/json")
        };
        request.Headers.Add(TestAuthHandler.UserHeader, 7.ToString(CultureInfo.InvariantCulture));

        using var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public void Create_stage_request_converts_the_time_to_utc()
    {
        var request = JsonSerializer.Deserialize<InterviewStageCreateRequest>(StageJson, Json)!;

        AssertUtc(request.ScheduledAt);
    }

    [Fact]
    public void Update_stage_request_converts_the_time_to_utc()
    {
        var request = JsonSerializer.Deserialize<InterviewStageUpdateRequest>(StageJson, Json)!;

        AssertUtc(request.ScheduledAt);
    }

    private static void AssertUtc(DateTimeOffset? actual)
    {
        Assert.NotNull(actual);
        Assert.Equal(TimeSpan.Zero, actual.Value.Offset);
        Assert.Equal(SameInstantInUtc, actual.Value);
    }
}
