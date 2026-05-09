// ══════════════════════════════════════════════════════════════════
// MIPD Auth Service — Login, Registration, Password hashing
// SRP: Chỉ quản lý business logic xác thực
//
// Ưu tiên SQL Server (bảng Users), fallback in-memory nếu DB lỗi.
// ══════════════════════════════════════════════════════════════════

using Microsoft.Data.SqlClient;

namespace MIPD.ApiGateway.Services;

/// <summary>
/// DTO cho request login.
/// </summary>
public record LoginRequest(string Email, string Password);

/// <summary>
/// DTO cho request register.
/// </summary>
public record RegisterRequest(string Email, string Password, string FullName, string Role);

/// <summary>
/// DTO cho response auth (token + user info).
/// </summary>
public record AuthResponse(string Token, string UserId, string Email, string FullName, string Role);

/// <summary>
/// User model.
/// </summary>
public class UserRecord
{
    public string UserId { get; set; } = Guid.NewGuid().ToString();
    public string Email { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public string FullName { get; set; } = "";
    public string Role { get; set; } = "Physician";
    public bool IsActive { get; set; } = true;
}

/// <summary>
/// Authentication service — login, register, validate.
/// Theo thuyết minh CV 7.3: xác thực OAuth2/JWT, phân quyền 4 roles.
/// </summary>
public class AuthService
{
    private readonly JwtService _jwtService;
    private readonly ILogger<AuthService> _logger;

    // In-memory fallback store for local resiliency.
    private static readonly List<UserRecord> _users = new()
    {
        new UserRecord
        {
            UserId = "00000000-0000-0000-0000-000000000001",
            Email = "admin@mipd.vn",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("admin123"),
            FullName = "System Administrator",
            Role = "Admin"
        }
    };

    private static readonly HashSet<string> ValidRoles = new()
    {
        "Admin", "Physician", "Pharmacist", "Nurse"
    };

    public AuthService(JwtService jwtService, ILogger<AuthService> logger)
    {
        _jwtService = jwtService;
        _logger = logger;
    }

    private string BuildConnectionString()
    {
        var server = Environment.GetEnvironmentVariable("DB_SERVER") ?? "localhost";
        var port = Environment.GetEnvironmentVariable("DB_PORT") ?? "1433";
        var database = Environment.GetEnvironmentVariable("DB_NAME") ?? "MIPD";
        var user = Environment.GetEnvironmentVariable("DB_USER") ?? "sa";
        var password = Environment.GetEnvironmentVariable("DB_PASSWORD") ?? "MipdAdmin@2026!";

        return $"Server={server},{port};Database={database};User ID={user};Password={password};Encrypt=True;TrustServerCertificate=True;Connection Timeout=5;";
    }

    private async Task<UserRecord?> GetUserByEmailFromDbAsync(string email)
    {
        const string sql = @"
SELECT TOP 1 UserId, Email, PasswordHash, FullName, Role, IsActive
FROM Users
WHERE Email = @Email";

        await using var conn = new SqlConnection(BuildConnectionString());
        await conn.OpenAsync();
        await using var cmd = new SqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("@Email", email);
        await using var reader = await cmd.ExecuteReaderAsync();

        if (!await reader.ReadAsync()) return null;

        return new UserRecord
        {
            UserId = reader["UserId"].ToString() ?? "",
            Email = reader["Email"].ToString() ?? "",
            PasswordHash = reader["PasswordHash"].ToString() ?? "",
            FullName = reader["FullName"].ToString() ?? "",
            Role = reader["Role"].ToString() ?? "Physician",
            IsActive = reader["IsActive"] is bool b && b
        };
    }

    private async Task<UserRecord?> GetUserByIdFromDbAsync(string userId)
    {
        const string sql = @"
SELECT TOP 1 UserId, Email, PasswordHash, FullName, Role, IsActive
FROM Users
WHERE UserId = @UserId";

        await using var conn = new SqlConnection(BuildConnectionString());
        await conn.OpenAsync();
        await using var cmd = new SqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("@UserId", Guid.Parse(userId));
        await using var reader = await cmd.ExecuteReaderAsync();

        if (!await reader.ReadAsync()) return null;

        return new UserRecord
        {
            UserId = reader["UserId"].ToString() ?? "",
            Email = reader["Email"].ToString() ?? "",
            PasswordHash = reader["PasswordHash"].ToString() ?? "",
            FullName = reader["FullName"].ToString() ?? "",
            Role = reader["Role"].ToString() ?? "Physician",
            IsActive = reader["IsActive"] is bool b && b
        };
    }

    private async Task<UserRecord?> InsertUserToDbAsync(RegisterRequest request)
    {
        const string existsSql = "SELECT COUNT(1) FROM Users WHERE Email = @Email";
        const string insertSql = @"
INSERT INTO Users (UserId, Email, PasswordHash, FullName, Role, IsActive, CreatedAt)
OUTPUT INSERTED.UserId
VALUES (@UserId, @Email, @PasswordHash, @FullName, @Role, 1, GETUTCDATE())";

        var userId = Guid.NewGuid();
        var passwordHash = BCrypt.Net.BCrypt.HashPassword(request.Password);

        await using var conn = new SqlConnection(BuildConnectionString());
        await conn.OpenAsync();

        await using (var existsCmd = new SqlCommand(existsSql, conn))
        {
            existsCmd.Parameters.AddWithValue("@Email", request.Email);
            var count = Convert.ToInt32(await existsCmd.ExecuteScalarAsync() ?? 0);
            if (count > 0) return null;
        }

        await using (var cmd = new SqlCommand(insertSql, conn))
        {
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@Email", request.Email);
            cmd.Parameters.AddWithValue("@PasswordHash", passwordHash);
            cmd.Parameters.AddWithValue("@FullName", request.FullName);
            cmd.Parameters.AddWithValue("@Role", request.Role);
            var inserted = await cmd.ExecuteScalarAsync();
            if (inserted is null) return null;
        }

        return new UserRecord
        {
            UserId = userId.ToString(),
            Email = request.Email,
            PasswordHash = passwordHash,
            FullName = request.FullName,
            Role = request.Role,
            IsActive = true,
        };
    }

    /// <summary>
    /// Đăng nhập — trả JWT token nếu xác thực thành công.
    /// </summary>
    public AuthResponse? Login(LoginRequest request)
    {
        UserRecord? user = null;

        try
        {
            user = GetUserByEmailFromDbAsync(request.Email).GetAwaiter().GetResult();
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "DB unavailable during login, fallback in-memory for {Email}", request.Email);
        }

        user ??= _users.FirstOrDefault(u =>
            u.Email.Equals(request.Email, StringComparison.OrdinalIgnoreCase));

        if (user is null || !user.IsActive)
        {
            _logger.LogWarning("Login failed: user {Email} not found", request.Email);
            return null;
        }

        if (!BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
        {
            _logger.LogWarning("Login failed: wrong password for {Email}", request.Email);
            return null;
        }

        var token = _jwtService.GenerateToken(user.UserId, user.Email, user.FullName, user.Role);
        _logger.LogInformation("Login success: {Email} (role: {Role})", user.Email, user.Role);

        return new AuthResponse(token, user.UserId, user.Email, user.FullName, user.Role);
    }

    /// <summary>
    /// Đăng ký tài khoản mới — trả JWT token nếu thành công.
    /// </summary>
    public (AuthResponse? Response, string? Error) Register(RegisterRequest request)
    {
        // Validate role
        if (!ValidRoles.Contains(request.Role))
            return (null, $"Invalid role. Must be: {string.Join(", ", ValidRoles)}");

        // Validate password
        if (string.IsNullOrWhiteSpace(request.Password) || request.Password.Length < 8)
            return (null, "Password must be at least 8 characters");

        try
        {
            var dbUser = InsertUserToDbAsync(request).GetAwaiter().GetResult();
            if (dbUser is null) return (null, "Email already registered");

            var dbToken = _jwtService.GenerateToken(dbUser.UserId, dbUser.Email, dbUser.FullName, dbUser.Role);
            return (new AuthResponse(dbToken, dbUser.UserId, dbUser.Email, dbUser.FullName, dbUser.Role), null);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "DB unavailable during register, fallback in-memory for {Email}", request.Email);
        }

        // In-memory fallback flow
        if (_users.Any(u => u.Email.Equals(request.Email, StringComparison.OrdinalIgnoreCase)))
            return (null, "Email already registered");

        var user = new UserRecord
        {
            Email = request.Email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password),
            FullName = request.FullName,
            Role = request.Role
        };

        _users.Add(user);
        _logger.LogInformation("User registered: {Email} (role: {Role})", user.Email, user.Role);

        var token = _jwtService.GenerateToken(user.UserId, user.Email, user.FullName, user.Role);
        return (new AuthResponse(token, user.UserId, user.Email, user.FullName, user.Role), null);
    }

    /// <summary>
    /// Lấy thông tin user theo ID.
    /// </summary>
    public UserRecord? GetUserById(string userId)
    {
        try
        {
            var dbUser = GetUserByIdFromDbAsync(userId).GetAwaiter().GetResult();
            if (dbUser is not null && dbUser.IsActive) return dbUser;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "DB unavailable during GetUserById, fallback in-memory for {UserId}", userId);
        }

        return _users.FirstOrDefault(u => u.UserId == userId && u.IsActive);
    }
}
