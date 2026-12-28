using System.ComponentModel.DataAnnotations;
using JobTracker.Api.Models;

namespace JobTracker.Api.Dtos;

public record JobApplicationResponse(
    int Id,
    string Company,
    string RoleTitle,
    ApplicationStatus Status,
    DateOnly DateApplied,
    string? Notes,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    List<InterviewStageResponse> InterviewStages,
    List<ApplicationDocumentResponse> Documents
);

public record InterviewStageResponse(
    int Id,
    string StageName,
    DateTimeOffset? ScheduledAt,
    InterviewOutcome Outcome,
    string? Notes
);

public record ApplicationDocumentResponse(
    int Id,
    DocumentType Type,
    string Label,
    string? Notes
);

public static class FieldLimits
{
    public const int NotesChars = 5000;
}

public record JobApplicationCreateRequest(
    [Required, StringLength(200)] string Company,
    [Required, StringLength(200)] string RoleTitle,
    ApplicationStatus Status,
    DateOnly DateApplied,
    [StringLength(FieldLimits.NotesChars)] string? Notes
);

public record JobApplicationUpdateRequest(
    [Required, StringLength(200)] string Company,
    [Required, StringLength(200)] string RoleTitle,
    ApplicationStatus Status,
    DateOnly DateApplied,
    [StringLength(FieldLimits.NotesChars)] string? Notes
);

public record InterviewStageCreateRequest(
    [Required, StringLength(200)] string StageName,
    DateTimeOffset? ScheduledAt,
    InterviewOutcome Outcome,
    [StringLength(FieldLimits.NotesChars)] string? Notes
)
{
    // Npgsql writes only offset-zero values to "timestamp with time zone",
    // so convert once here, where the value enters the API.
    public DateTimeOffset? ScheduledAt { get; init; } = ScheduledAt?.ToUniversalTime();
}

public record InterviewStageUpdateRequest(
    [Required, StringLength(200)] string StageName,
    DateTimeOffset? ScheduledAt,
    InterviewOutcome Outcome,
    [StringLength(FieldLimits.NotesChars)] string? Notes
)
{
    // Npgsql writes only offset-zero values to "timestamp with time zone",
    // so convert once here, where the value enters the API.
    public DateTimeOffset? ScheduledAt { get; init; } = ScheduledAt?.ToUniversalTime();
}

public record ApplicationDocumentCreateRequest(
    DocumentType Type,
    [Required, StringLength(200)] string Label,
    [StringLength(FieldLimits.NotesChars)] string? Notes
);

public record ApplicationDocumentUpdateRequest(
    DocumentType Type,
    [Required, StringLength(200)] string Label,
    [StringLength(FieldLimits.NotesChars)] string? Notes
);