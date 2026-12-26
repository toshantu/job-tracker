using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Serialization;
using JobTracker.Api.Auth;
using JobTracker.Api.Data;
using JobTracker.Api.Models;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;

namespace JobTracker.Api.Endpoints;

public static class AuthEndpoints
{
    private const string GoogleCorrelationCookieName = "google_oauth_correlation";
    private const string GoogleDataProtectionPurpose = "GoogleOAuthCorrelation";
    private const string GitHubCorrelationCookieName = "github_oauth_correlation";
    private const string GitHubDataProtectionPurpose = "GitHubOAuthCorrelation";
    private const string GitHubAuthorizeEndpoint = "https://github.com/login/oauth/authorize";
    private const string GitHubTokenEndpoint = "https://github.com/login/oauth/access_token";
    private const string GitHubUserEndpoint = "https://api.github.com/user";
    private const string SignInLogCategory = "JobTracker.Api.SignIn";

    // The only values ever put in ?authError=. The frontend turns each one into its own message.
    private const string Cancelled = "cancelled";
    private const string Expired = "expired";
    private const string Failed = "failed";


    private record GoogleTokenResponse(
        [property: JsonPropertyName("id_token")] string? IdToken
    );

    private record OAuthErrorResponse(
        [property: JsonPropertyName("error")] string? Error
    );

    private record GitHubTokenResponse(
        [property: JsonPropertyName("access_token")] string? AccessToken,
        [property: JsonPropertyName("error")] string? Error,
        [property: JsonPropertyName("error_description")] string? ErrorDescription
    );

    private record GitHubUserResponse(
        [property: JsonPropertyName("id")] long Id,
        [property: JsonPropertyName("login")] string? Login,
        [property: JsonPropertyName("name")] string? Name,
        [property: JsonPropertyName("email")] string? Email
    );

    // The callback is a page navigation, so whatever it returns is what the person sees. Send them back to
    // the app with a short code and keep the reason in the server log: an address is saved in history, and
    // anyone can type one.
    private static IResult SignInFailed(HttpContext httpContext, string provider, string code, string reason, Exception? exception = null)
    {
        var services = httpContext.RequestServices;
        services.GetRequiredService<ILoggerFactory>()
            .CreateLogger(SignInLogCategory)
            .LogWarning(exception, "{Provider} sign-in failed ({Code}): {Reason}", provider, code, reason);

        var origin = services.GetRequiredService<IOptions<AppOptions>>().Value.PublicOrigin;
        return Results.Redirect($"{origin}/?authError={code}");
    }

    // A refused token exchange carries a short code such as "invalid_grant". That is all that is logged
    // from the reply.
    private static async Task<string> ReadOAuthErrorCode(HttpResponseMessage response)
    {
        try
        {
            var reply = await response.Content.ReadFromJsonAsync<OAuthErrorResponse>();
            return reply?.Error is { Length: > 0 and <= 40 } code && code.All(c => char.IsAsciiLetter(c) || c == '_')
                ? code
                : "(no error code)";
        }
        catch (Exception exception) when (exception is JsonException or NotSupportedException or InvalidOperationException)
        {
            return "(unreadable body)";
        }
    }

    // For what the handlers do not check themselves: a provider that cannot be reached or answers with
    // something unreadable, or a database error.
    private static Func<EndpointFilterInvocationContext, EndpointFilterDelegate, ValueTask<object?>> CatchSignInErrors(string provider) =>
        async (context, next) =>
        {
            try
            {
                return await next(context);
            }
            catch (Exception exception)
            {
                return SignInFailed(context.HttpContext, provider, Failed, "unexpected error", exception);
            }
        };

    public static void MapAuthEndpoints(this WebApplication app)
    {
        app.MapGet("/auth/google/login", async (
            HttpContext httpContext,
            IOptions<AppOptions> appOptions,
            IOptions<GoogleAuthOptions> googleOptions,
            IConfigurationManager<OpenIdConnectConfiguration> googleConfigManager,
            IDataProtectionProvider dataProtectionProvider) =>
        {
            var codeVerifier = PkceHelper.GenerateCodeVerifier();
            var codeChallenge = PkceHelper.ComputeCodeChallenge(codeVerifier);
            var state = PkceHelper.GenerateRandomToken();
            var nonce = PkceHelper.GenerateRandomToken();

            var correlationData = new OAuthCorrelationData(codeVerifier, state, nonce);
            var protector = dataProtectionProvider.CreateProtector(GoogleDataProtectionPurpose);
            var protectedPayload = protector.Protect(JsonSerializer.Serialize(correlationData));

            httpContext.Response.Cookies.Append(GoogleCorrelationCookieName, protectedPayload, new CookieOptions
            {
                HttpOnly = true,
                Secure = true,
                SameSite = SameSiteMode.Lax,
                Expires = DateTimeOffset.UtcNow.AddMinutes(10),
                IsEssential = true
            });

            var googleConfig = await googleConfigManager.GetConfigurationAsync(CancellationToken.None);
            var redirectUri = $"{appOptions.Value.PublicOrigin}/api/auth/google/callback";

            var authorizeUrl = QueryHelpers.AddQueryString(googleConfig.AuthorizationEndpoint, new Dictionary<string, string?>
            {
                ["client_id"] = googleOptions.Value.ClientId,
                ["redirect_uri"] = redirectUri,
                ["response_type"] = "code",
                ["scope"] = "openid email profile",
                ["state"] = state,
                ["nonce"] = nonce,
                ["code_challenge"] = codeChallenge,
                ["code_challenge_method"] = "S256",
                ["prompt"] = "select_account",
            });

            return Results.Redirect(authorizeUrl);
        }).AddEndpointFilter(CatchSignInErrors("Google"));
  
        app.MapGet("/auth/google/callback", async (
            HttpContext httpContext,
            HttpRequest request,
            IOptions<AppOptions> appOptions,
            IOptions<GoogleAuthOptions> googleOptions,
            IConfigurationManager<OpenIdConnectConfiguration> googleConfigManager,
            IDataProtectionProvider dataProtectionProvider,
            IHttpClientFactory httpClientFactory,
            AppDbContext db) =>
        {
            // 1. Correlation cookie must exist and must unprotect cleanly. Single-use: delete immediately.
            if (!request.Cookies.TryGetValue(GoogleCorrelationCookieName, out var protectedCorrelation))
            {
                return SignInFailed(httpContext, "Google", Expired, "no login cookie");
            }
            httpContext.Response.Cookies.Delete(GoogleCorrelationCookieName);

            OAuthCorrelationData correlation;
            try
            {
                var protector = dataProtectionProvider.CreateProtector(GoogleDataProtectionPurpose);
                var json = protector.Unprotect(protectedCorrelation);
                correlation = JsonSerializer.Deserialize<OAuthCorrelationData>(json)
                    ?? throw new InvalidOperationException("Empty correlation payload.");
            }
            catch
            {
                return SignInFailed(httpContext, "Google", Expired, "login cookie could not be read");
            }

            // 2. state must match before anything else in the query string is trusted.
            var returnedState = request.Query["state"].ToString();
            if (string.IsNullOrEmpty(returnedState) || returnedState != correlation.State)
            {
                return SignInFailed(httpContext, "Google", Failed, "state did not match");
            }

            // 3. Now safe to check whether Google reported an error (e.g. consent denied).
            if (request.Query.TryGetValue("error", out var errorValue))
            {
                return SignInFailed(httpContext, "Google", errorValue == "access_denied" ? Cancelled : Failed, "Google returned an error");
            }

            var code = request.Query["code"].ToString();
            if (string.IsNullOrEmpty(code))
            {
                return SignInFailed(httpContext, "Google", Failed, "no authorization code");
            }

            var googleConfig = await googleConfigManager.GetConfigurationAsync(CancellationToken.None);
            var redirectUri = $"{appOptions.Value.PublicOrigin}/api/auth/google/callback";

            // 4. Exchange the code for tokens, proving possession via the PKCE verifier.
            var httpClient = httpClientFactory.CreateClient("Google");
            var tokenResponse = await httpClient.PostAsync(googleConfig.TokenEndpoint, new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["grant_type"] = "authorization_code",
                ["code"] = code,
                ["redirect_uri"] = redirectUri,
                ["client_id"] = googleOptions.Value.ClientId,
                ["client_secret"] = googleOptions.Value.ClientSecret,
                ["code_verifier"] = correlation.CodeVerifier,
            }));

            if (!tokenResponse.IsSuccessStatusCode)
            {
                var errorCode = await ReadOAuthErrorCode(tokenResponse);
                return SignInFailed(httpContext, "Google", Failed, $"token exchange returned {(int)tokenResponse.StatusCode} {errorCode}");
            }

            var tokenData = await tokenResponse.Content.ReadFromJsonAsync<GoogleTokenResponse>();
            if (string.IsNullOrEmpty(tokenData?.IdToken))
            {
                return SignInFailed(httpContext, "Google", Failed, "token reply had no id_token");
            }

            // 5. Validate the id_token: signature, issuer, audience, expiry — then nonce by hand.
            var tokenHandler = new JsonWebTokenHandler();
            var validationParameters = new TokenValidationParameters
            {
                ValidIssuer = googleConfig.Issuer,
                ValidAudience = googleOptions.Value.ClientId,
                IssuerSigningKeys = googleConfig.SigningKeys,
                ValidateIssuer = true,
                ValidateAudience = true,
                ValidateLifetime = true,
                ValidateIssuerSigningKey = true,
                RequireSignedTokens = true,
                RequireExpirationTime = true,
            };

            var validationResult = await tokenHandler.ValidateTokenAsync(tokenData.IdToken, validationParameters);
            if (!validationResult.IsValid)
            {
                return SignInFailed(httpContext, "Google", Failed, "id_token did not validate", validationResult.Exception);
            }

            if (!validationResult.Claims.TryGetValue("nonce", out var nonceClaim) || nonceClaim?.ToString() != correlation.Nonce)
            {
                return SignInFailed(httpContext, "Google", Failed, "nonce did not match");
            }

            var providerSubject = validationResult.Claims["sub"]?.ToString();
            var email = validationResult.Claims.TryGetValue("email", out var emailClaim) ? emailClaim?.ToString() : null;
            var displayName = validationResult.Claims.TryGetValue("name", out var nameClaim) ? nameClaim?.ToString() : null;

            // 6. Upsert the User, keyed on (Provider, ProviderSubject) — never on email.
            var user = await db.Users.FirstOrDefaultAsync(u => u.Provider == AuthProvider.Google && u.ProviderSubject == providerSubject);
            if (user is null)
            {
                user = new User { Provider = AuthProvider.Google, ProviderSubject = providerSubject! };
                db.Users.Add(user);
            }
            user.Email = email;
            user.DisplayName = displayName;
            await db.SaveChangesAsync();

            // 7. Issue the session. Google's own tokens are discarded here — never stored.
            var claims = new List<Claim> { new System.Security.Claims.Claim(ClaimTypes.NameIdentifier, user.Id.ToString()) };
            if (email is not null) claims.Add(new System.Security.Claims.Claim(ClaimTypes.Email, email));
            if (displayName is not null) claims.Add(new System.Security.Claims.Claim(ClaimTypes.Name, displayName));

            var identity = new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme);
            await httpContext.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, new ClaimsPrincipal(identity));

            return Results.Redirect(appOptions.Value.PublicOrigin);
        }).AddEndpointFilter(CatchSignInErrors("Google"));

         app.MapGet("/auth/github/login", (
            HttpContext httpContext,
            IOptions<AppOptions> appOptions,
            IOptions<GitHubAuthOptions> gitHubOptions,
            IDataProtectionProvider dataProtectionProvider) =>
        {
            var codeVerifier = PkceHelper.GenerateCodeVerifier();
            var codeChallenge = PkceHelper.ComputeCodeChallenge(codeVerifier);
            var state = PkceHelper.GenerateRandomToken();

            var correlationData = new GitHubOAuthCorrelationData(codeVerifier, state);
            var protector = dataProtectionProvider.CreateProtector(GitHubDataProtectionPurpose);
            var protectedPayload = protector.Protect(JsonSerializer.Serialize(correlationData));

            httpContext.Response.Cookies.Append(GitHubCorrelationCookieName, protectedPayload, new CookieOptions
            {
                HttpOnly = true,
                Secure = true,
                SameSite = SameSiteMode.Lax,
                Expires = DateTimeOffset.UtcNow.AddMinutes(10),
                IsEssential = true
            });

            var redirectUri = $"{appOptions.Value.PublicOrigin}/api/auth/github/callback";

            var authorizeUrl = QueryHelpers.AddQueryString(GitHubAuthorizeEndpoint, new Dictionary<string, string?>
            {
                ["client_id"] = gitHubOptions.Value.ClientId,
                ["redirect_uri"] = redirectUri,
                ["state"] = state,
                ["code_challenge"] = codeChallenge,
                ["code_challenge_method"] = "S256",
            });

            return Results.Redirect(authorizeUrl);
        }).AddEndpointFilter(CatchSignInErrors("GitHub"));

        app.MapGet("/auth/github/callback", async (
            HttpContext httpContext,
            HttpRequest request,
            IOptions<AppOptions> appOptions,
            IOptions<GitHubAuthOptions> githubOptions,
            IDataProtectionProvider dataProtectionProvider,
            IHttpClientFactory httpClientFactory,
            AppDbContext db) =>
        {
            // 1. Correlation cookie must exist and must unprotect cleanly. Single-use: delete immediately.
            if (!request.Cookies.TryGetValue(GitHubCorrelationCookieName, out var protectedCorrelation))
            {
                return SignInFailed(httpContext, "GitHub", Expired, "no login cookie");
            }
            httpContext.Response.Cookies.Delete(GitHubCorrelationCookieName);

            GitHubOAuthCorrelationData correlation;
            try
            {
                var protector = dataProtectionProvider.CreateProtector(GitHubDataProtectionPurpose);
                var json = protector.Unprotect(protectedCorrelation);
                correlation = JsonSerializer.Deserialize<GitHubOAuthCorrelationData>(json)
                    ?? throw new InvalidOperationException("Empty correlation payload.");
            }
            catch
            {
                return SignInFailed(httpContext, "GitHub", Expired, "login cookie could not be read");
            }

            // 2. state must match before anything else in the query string is trusted.
            var returnedState = request.Query["state"].ToString();
            if (string.IsNullOrEmpty(returnedState) || returnedState != correlation.State)
            {
                return SignInFailed(httpContext, "GitHub", Failed, "state did not match");
            }

            // 3. Now safe to check whether GitHub reported an error (e.g. access denied).
            if (request.Query.TryGetValue("error", out var errorValue))
            {
                return SignInFailed(httpContext, "GitHub", errorValue == "access_denied" ? Cancelled : Failed, "GitHub returned an error");
            }

            var code = request.Query["code"].ToString();
            if (string.IsNullOrEmpty(code))
            {
                return SignInFailed(httpContext, "GitHub", Failed, "no authorization code");
            }

            var redirectUri = $"{appOptions.Value.PublicOrigin}/api/auth/github/callback";
            var httpClient = httpClientFactory.CreateClient("GitHub");

            // 4. Exchange the code for an access token, proving possession via the PKCE verifier.
            using var tokenRequest = new HttpRequestMessage(HttpMethod.Post, GitHubTokenEndpoint)
            {
                Content = new FormUrlEncodedContent(new Dictionary<string, string>
                {
                    ["client_id"] = githubOptions.Value.ClientId,
                    ["client_secret"] = githubOptions.Value.ClientSecret,
                    ["code"] = code,
                    ["redirect_uri"] = redirectUri,
                    ["code_verifier"] = correlation.CodeVerifier,
                })
            };
            tokenRequest.Headers.Accept.ParseAdd("application/json");

            using var tokenResponse = await httpClient.SendAsync(tokenRequest);
            if (!tokenResponse.IsSuccessStatusCode)
            {
                return SignInFailed(httpContext, "GitHub", Failed, $"token exchange returned {(int)tokenResponse.StatusCode}");
            }

            var tokenData = await tokenResponse.Content.ReadFromJsonAsync<GitHubTokenResponse>();
            if (tokenData is null || !string.IsNullOrEmpty(tokenData.Error) || string.IsNullOrEmpty(tokenData.AccessToken))
            {
                return SignInFailed(httpContext, "GitHub", Failed, $"token exchange was refused: {tokenData?.Error?.ReplaceLineEndings(" ")}");
            }

            // 5. Identity comes from GitHub's own API: there is no id_token to validate.
            using var userRequest = new HttpRequestMessage(HttpMethod.Get, GitHubUserEndpoint);
            userRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", tokenData.AccessToken);
            userRequest.Headers.Accept.ParseAdd("application/vnd.github+json");
            userRequest.Headers.Add("X-GitHub-Api-Version", "2022-11-28");

            using var userResponse = await httpClient.SendAsync(userRequest);
            if (!userResponse.IsSuccessStatusCode)
            {
                return SignInFailed(httpContext, "GitHub", Failed, $"user lookup returned {(int)userResponse.StatusCode}");
            }

            var githubUser = await userResponse.Content.ReadFromJsonAsync<GitHubUserResponse>();
            if (githubUser is null || githubUser.Id <= 0)
            {
                return SignInFailed(httpContext, "GitHub", Failed, "user reply had no id");
            }

            // 6. Upsert the User, keyed on (Provider, ProviderSubject) — the numeric id, never the username.
            var providerSubject = githubUser.Id.ToString();
            var displayName = !string.IsNullOrWhiteSpace(githubUser.Name) ? githubUser.Name : githubUser.Login;

            var user = await db.Users.FirstOrDefaultAsync(u => u.Provider == AuthProvider.GitHub && u.ProviderSubject == providerSubject);
            if (user is null)
            {
                user = new User { Provider = AuthProvider.GitHub, ProviderSubject = providerSubject };
                db.Users.Add(user);
            }
            if (githubUser.Email is not null) user.Email = githubUser.Email;
            user.DisplayName = displayName;
            await db.SaveChangesAsync();

            // 7. Issue the session. GitHub's token is discarded here — never stored.
            var claims = new List<Claim> { new System.Security.Claims.Claim(ClaimTypes.NameIdentifier, user.Id.ToString()) };
            if (user.Email is not null) claims.Add(new System.Security.Claims.Claim(ClaimTypes.Email, user.Email));
            if (user.DisplayName is not null) claims.Add(new System.Security.Claims.Claim(ClaimTypes.Name, user.DisplayName));

            var identity = new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme);
            await httpContext.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, new ClaimsPrincipal(identity));

            return Results.Redirect(appOptions.Value.PublicOrigin);
        }).AddEndpointFilter(CatchSignInErrors("GitHub"));

        app.MapGet("/auth/me", (ClaimsPrincipal user) =>
        {
            return Results.Ok(new
            {
                userId = user.FindFirstValue(ClaimTypes.NameIdentifier),
                email = user.FindFirstValue(ClaimTypes.Email),
                displayName = user.FindFirstValue(ClaimTypes.Name),
                isAdmin = user.IsInRole(AppRoles.Admin),
            });
        })
        .RequireAuthorization();

        app.MapPost("/auth/logout", async (HttpContext httpContext) =>
        {
            await httpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            return Results.Ok();
        });
    }
}