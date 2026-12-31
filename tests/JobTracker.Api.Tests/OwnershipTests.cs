using System.Globalization;
using System.Net;
using System.Text;
using System.Text.Json;
using JobTracker.Api.Data;
using JobTracker.Api.Models;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

namespace JobTracker.Api.Tests;

// One user must never see or change another user's data. These tests use a real relational
// database (SQLite in memory), so the queries' user filters actually run.
public sealed class OwnershipTests : IDisposable
{
    private const int Owner = 1;
    private const int Stranger = 2;

    private const string ApplicationBody = """{"company":"Changed","roleTitle":"Changed","status":"Offer","dateApplied":"2027-01-05"}""";
    private const string StageBody = """{"stageName":"Changed","outcome":"Passed"}""";
    private const string DocumentBody = """{"type":"CoverLetter","label":"Changed"}""";

    // The database lives as long as this connection stays open. xUnit makes a new one per test.
    private readonly SqliteConnection _connection = new("Data Source=:memory:");
    private readonly ApiFactory _baseFactory = new();
    private readonly WebApplicationFactory<Program> _factory;
    private readonly HttpClient _client;

    private int _applicationId;
    private int _stageId;
    private int _documentId;
    private int _strangerApplicationId;

    public OwnershipTests()
    {
        _connection.Open();
        _factory = _baseFactory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
        {
            // Both registrations must go, or EF sees the Postgres and SQLite providers together.
            services.RemoveAll<DbContextOptions<AppDbContext>>();
            services.RemoveAll<IDbContextOptionsConfiguration<AppDbContext>>();
            services.AddDbContext<AppDbContext>(options => options.UseSqlite(_connection));
        }));
        _client = _factory.CreateClient();
        Seed();
    }

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
        _baseFactory.Dispose();
        _connection.Dispose();
    }

    [Theory]
    [InlineData("GET", "/job-applications/{app}", null, HttpStatusCode.OK)]
    [InlineData("PUT", "/job-applications/{app}", ApplicationBody, HttpStatusCode.OK)]
    [InlineData("DELETE", "/job-applications/{app}", null, HttpStatusCode.NoContent)]
    [InlineData("POST", "/job-applications/{app}/interview-stages", StageBody, HttpStatusCode.Created)]
    [InlineData("PUT", "/job-applications/{app}/interview-stages/{stage}", StageBody, HttpStatusCode.OK)]
    [InlineData("DELETE", "/job-applications/{app}/interview-stages/{stage}", null, HttpStatusCode.NoContent)]
    [InlineData("POST", "/job-applications/{app}/documents", DocumentBody, HttpStatusCode.Created)]
    [InlineData("PUT", "/job-applications/{app}/documents/{doc}", DocumentBody, HttpStatusCode.OK)]
    [InlineData("DELETE", "/job-applications/{app}/documents/{doc}", null, HttpStatusCode.NoContent)]
    public async Task Only_the_owner_can_use_a_record(string method, string path, string? body, HttpStatusCode ownerStatus)
    {
        var url = Fill(path, _applicationId);
        var before = Snapshot();

        Assert.Equal(HttpStatusCode.NotFound, (await Send(Stranger, method, url, body)).Status);
        Assert.Equal(before, Snapshot());

        // The same request works for the owner, so the 404 above was not caused by a wrong address or body.
        Assert.Equal(ownerStatus, (await Send(Owner, method, url, body)).Status);
    }

    // The stranger names their own application, but the owner's stage or document inside it.
    [Theory]
    [InlineData("PUT", "/job-applications/{app}/interview-stages/{stage}", StageBody)]
    [InlineData("DELETE", "/job-applications/{app}/interview-stages/{stage}", null)]
    [InlineData("PUT", "/job-applications/{app}/documents/{doc}", DocumentBody)]
    [InlineData("DELETE", "/job-applications/{app}/documents/{doc}", null)]
    public async Task Another_users_child_record_cannot_be_reached_through_your_own_application(string method, string path, string? body)
    {
        var before = Snapshot();

        Assert.Equal(HttpStatusCode.NotFound, (await Send(Stranger, method, Fill(path, _strangerApplicationId), body)).Status);
        Assert.Equal(before, Snapshot());
    }

    [Theory]
    [InlineData(Owner)]
    [InlineData(Stranger)]
    public async Task The_list_holds_only_your_own_applications(int user)
    {
        var (status, json) = await Send(user, "GET", "/job-applications", null);

        Assert.Equal(HttpStatusCode.OK, status);
        using var document = JsonDocument.Parse(json);
        var ids = document.RootElement.EnumerateArray().Select(item => item.GetProperty("id").GetInt32());
        Assert.Equal(new[] { user == Owner ? _applicationId : _strangerApplicationId }, ids);
    }

    private string Fill(string path, int applicationId) => path
        .Replace("{app}", applicationId.ToString(CultureInfo.InvariantCulture))
        .Replace("{stage}", _stageId.ToString(CultureInfo.InvariantCulture))
        .Replace("{doc}", _documentId.ToString(CultureInfo.InvariantCulture));

    private async Task<(HttpStatusCode Status, string Body)> Send(int user, string method, string url, string? body)
    {
        using var request = new HttpRequestMessage(new HttpMethod(method), url);
        request.Headers.Add(TestAuthHandler.UserHeader, user.ToString(CultureInfo.InvariantCulture));
        if (body is not null)
        {
            request.Content = new StringContent(body, Encoding.UTF8, "application/json");
        }

        using var response = await _client.SendAsync(request);
        return (response.StatusCode, await response.Content.ReadAsStringAsync());
    }

    private void Seed()
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.Database.EnsureCreated();

        var application = new JobApplication
        {
            User = new User { Id = Owner, Provider = AuthProvider.Google, ProviderSubject = "owner" },
            Company = "Acme",
            RoleTitle = "Engineer",
        };
        var stage = new InterviewStage { JobApplication = application, StageName = "Phone screen" };
        var cv = new ApplicationDocument { JobApplication = application, Type = DocumentType.Cv, Label = "Version 1" };
        var strangerApplication = new JobApplication
        {
            User = new User { Id = Stranger, Provider = AuthProvider.GitHub, ProviderSubject = "stranger" },
            Company = "Other",
            RoleTitle = "Analyst",
        };

        db.AddRange(application, stage, cv, strangerApplication);
        db.SaveChanges();

        (_applicationId, _stageId, _documentId, _strangerApplicationId) =
            (application.Id, stage.Id, cv.Id, strangerApplication.Id);
    }

    // Everything stored, as one string, so that any change at all shows up.
    private string Snapshot()
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var applications = db.JobApplications.AsNoTracking().OrderBy(a => a.Id)
            .Select(a => $"{a.Id}|{a.UserId}|{a.Company}|{a.RoleTitle}|{a.Status}|{a.DateApplied}|{a.Notes}").ToList();
        var stages = db.InterviewStages.AsNoTracking().OrderBy(s => s.Id)
            .Select(s => $"{s.Id}|{s.JobApplicationId}|{s.StageName}|{s.Outcome}|{s.Notes}").ToList();
        var documents = db.ApplicationDocuments.AsNoTracking().OrderBy(d => d.Id)
            .Select(d => $"{d.Id}|{d.JobApplicationId}|{d.Type}|{d.Label}|{d.Notes}").ToList();

        return string.Join("\n", applications.Concat(stages).Concat(documents));
    }
}
