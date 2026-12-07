using JobTracker.Api.Auth;
using JobTracker.Api.Data;

namespace JobTracker.Api.Endpoints;

public static class HealthEndpoints
{
    public static void MapHealthEndpoints(this WebApplication app)
    {
        app.MapGet("/health/live", () => Results.Ok(new { status = "live" }));

        app.MapGet("/health/db", async (AppDbContext db) =>
        {
            var canConnect = await db.Database.CanConnectAsync();
            return canConnect
                ? Results.Ok(new { status = "connected" })
                : Results.Problem("Cannot reach the database");
        })
        .RequireAuthorization(policy => policy.RequireAuthenticatedUser().RequireRole(AppRoles.Admin));
    }
}
