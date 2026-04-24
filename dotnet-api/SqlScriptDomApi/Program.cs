using Microsoft.AspNetCore.Mvc;
using Microsoft.SqlServer.TransactSql.ScriptDom;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin().AllowAnyMethod().AllowAnyHeader());
});

var app = builder.Build();
app.UseCors();

// ─── Health check ────────────────────────────────────────────────────────────
app.MapGet("/health", () => Results.Ok(new { status = "ok", version = "180.6.0" }));

// ─── Parse endpoint ──────────────────────────────────────────────────────────
app.MapPost("/parse", ([FromBody] ParseRequest req) =>
{
    try
    {
        var parser = CreateParser(req.SqlVersion);
        var reader = new StringReader(req.Sql ?? "");
        var fragment = parser.Parse(reader, out IList<ParseError> errors);

        var astNode = fragment != null ? SerializeFragment(fragment) : null;
        var tokens = GetTokens(req.Sql ?? "", req.SqlVersion);

        return Results.Ok(new ParseResponse
        {
            Success = errors.Count == 0,
            Ast = astNode,
            Errors = errors.Select(e => new ParseErrorDto
            {
                Number = e.Number,
                Message = e.Message,
                Line = e.Line,
                Column = e.Column,
                Offset = e.Offset,
                Severity = "Error"
            }).ToList(),
            Tokens = tokens,
            StatementCount = (fragment as TSqlScript)?.Batches?.Sum(b => b.Statements.Count) ?? 0
        });
    }
    catch (Exception ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

// ─── Format endpoint ─────────────────────────────────────────────────────────
app.MapPost("/format", ([FromBody] FormatRequest req) =>
{
    try
    {
        var parser = CreateParser(req.SqlVersion);
        var reader = new StringReader(req.Sql ?? "");
        var fragment = parser.Parse(reader, out IList<ParseError> errors);

        if (errors.Count > 0 && req.RequireNoErrors == true)
        {
            return Results.Ok(new FormatResponse
            {
                Success = false,
                FormattedSql = null,
                Errors = errors.Select(e => new ParseErrorDto
                {
                    Number = e.Number,
                    Message = e.Message,
                    Line = e.Line,
                    Column = e.Column,
                    Offset = e.Offset,
                    Severity = "Error"
                }).ToList()
            });
        }

        var generator = new Sql160ScriptGenerator(new SqlScriptGeneratorOptions
        {
            KeywordCasing = req.KeywordCasing switch
            {
                "lowercase" => KeywordCasing.Lowercase,
                "uppercase" => KeywordCasing.Uppercase,
                _ => KeywordCasing.Uppercase
            },
            IndentationSize = req.IndentSize ?? 4,
            NewLineBeforeFromClause = req.NewLineBeforeFromClause ?? true,
            NewLineBeforeWhereClause = req.NewLineBeforeWhereClause ?? true,
            NewLineBeforeOrderByClause = req.NewLineBeforeOrderByClause ?? true,
            NewLineBeforeGroupByClause = req.NewLineBeforeGroupByClause ?? true,
            NewLineBeforeHavingClause = req.NewLineBeforeHavingClause ?? true,
            AlignClauseBodies = req.AlignClauseBodies ?? true,
            IncludeSemicolons = req.IncludeSemicolons ?? false,
        });

        generator.GenerateScript(fragment, out string formattedSql);

        return Results.Ok(new FormatResponse
        {
            Success = true,
            FormattedSql = formattedSql,
            Errors = errors.Select(e => new ParseErrorDto
            {
                Number = e.Number,
                Message = e.Message,
                Line = e.Line,
                Column = e.Column,
                Offset = e.Offset,
                Severity = "Error"
            }).ToList()
        });
    }
    catch (Exception ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

// ─── Tokenize endpoint ────────────────────────────────────────────────────────
app.MapPost("/tokenize", ([FromBody] TokenizeRequest req) =>
{
    try
    {
        var tokens = GetTokens(req.Sql ?? "", req.SqlVersion);
        return Results.Ok(new { success = true, tokens });
    }
    catch (Exception ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.Run();

// ─── Helpers ─────────────────────────────────────────────────────────────────

static TSqlParser CreateParser(string? version) => version switch
{
    "2008" => new TSql80Parser(true),
    "2008R2" => new TSql100Parser(true),
    "2012" => new TSql110Parser(true),
    "2014" => new TSql120Parser(true),
    "2016" => new TSql130Parser(true),
    "2017" => new TSql140Parser(true),
    "2019" => new TSql150Parser(true),
    "2022" => new TSql160Parser(true),
    _ => new TSql160Parser(true)
};

static List<TokenDto> GetTokens(string sql, string? version)
{
    var parser = CreateParser(version);
    var reader = new StringReader(sql);
    var tokenStream = parser.GetTokenStream(reader, out IList<ParseError> _);
    var result = new List<TokenDto>();
    for (int i = 0; i < tokenStream.Count; i++)
    {
        var t = tokenStream[i];
        result.Add(new TokenDto
        {
            Index = i,
            TokenType = t.TokenType.ToString(),
            Text = t.Text,
            Line = t.Line,
            Column = t.Column,
            Offset = t.Offset,
            IsKeyword = IsKeywordToken(t.TokenType)
        });
    }
    return result;
}

static bool IsKeywordToken(TSqlTokenType type)
{
    var name = type.ToString();
    // Heuristic: keywords are named with uppercase start but aren't literals/punctuation
    var nonKeywords = new HashSet<string> {
        "Integer", "Numeric", "AsciiString", "UnicodeString", "Variable",
        "Identifier", "Dot", "Comma", "LeftParenthesis", "RightParenthesis",
        "Semicolon", "Star", "EqualsSign", "WhiteSpace", "EndOfFile",
        "SingleLineComment", "MultilineComment", "Plus", "Minus", "Divide",
        "PercentSign", "Tilde", "Ampersand", "VerticalLine", "Circumflex",
        "GreaterThan", "LessThan", "Bang", "LeftCurly", "RightCurly",
        "At", "Dollar", "Hash", "Colon", "QuestionMark"
    };
    return !nonKeywords.Contains(name) && name.Length > 0 && char.IsUpper(name[0]);
}

static AstNodeDto? SerializeFragment(TSqlFragment fragment)
{
    if (fragment == null) return null;
    return SerializeNode(fragment, 0);
}

static AstNodeDto SerializeNode(TSqlFragment node, int depth)
{
    var type = node.GetType();
    var dto = new AstNodeDto
    {
        NodeType = type.Name,
        StartLine = node.StartLine,
        StartColumn = node.StartColumn,
        StartOffset = node.StartOffset,
        FragmentLength = node.FragmentLength,
        Properties = new Dictionary<string, object?>(),
        Children = new List<AstNodeDto>()
    };

    if (depth > 25) return dto;

    foreach (var prop in type.GetProperties(System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Instance))
    {
        if (prop.Name is "StartLine" or "StartColumn" or "StartOffset" or "FragmentLength"
            or "ScriptTokenStream" or "FirstTokenIndex" or "LastTokenIndex") continue;

        try
        {
            var value = prop.GetValue(node);
            if (value == null) continue;

            if (value is TSqlFragment childFragment)
            {
                var childDto = SerializeNode(childFragment, depth + 1);
                childDto.PropertyName = prop.Name;
                dto.Children!.Add(childDto);
                dto.Properties[prop.Name] = $"[{childFragment.GetType().Name}]";
            }
            else if (value is System.Collections.IList list && list.Count > 0 && list[0] is TSqlFragment)
            {
                var listDto = new AstNodeDto
                {
                    NodeType = $"{prop.Name} [{list.Count}]",
                    PropertyName = prop.Name,
                    StartLine = node.StartLine,
                    StartColumn = node.StartColumn,
                    StartOffset = node.StartOffset,
                    FragmentLength = node.FragmentLength,
                    Properties = new Dictionary<string, object?> { ["count"] = list.Count.ToString() },
                    Children = new List<AstNodeDto>(),
                    IsList = true
                };
                foreach (var item in list)
                {
                    if (item is TSqlFragment childItem)
                    {
                        var childDto = SerializeNode(childItem, depth + 2);
                        listDto.Children!.Add(childDto);
                    }
                }
                dto.Children!.Add(listDto);
                dto.Properties[prop.Name] = $"[List ({list.Count})]";
            }
            else if (value is string || value is bool || value is int || value is long ||
                     value is double || value is float || value?.GetType().IsEnum == true)
            {
                dto.Properties[prop.Name] = value?.ToString();
            }
        }
        catch { /* skip inaccessible properties */ }
    }

    return dto;
}

// ─── DTOs ─────────────────────────────────────────────────────────────────────

record ParseRequest
{
    [JsonPropertyName("sql")] public string? Sql { get; init; }
    [JsonPropertyName("sqlVersion")] public string? SqlVersion { get; init; }
}

record FormatRequest
{
    [JsonPropertyName("sql")] public string? Sql { get; init; }
    [JsonPropertyName("sqlVersion")] public string? SqlVersion { get; init; }
    [JsonPropertyName("keywordCasing")] public string? KeywordCasing { get; init; }
    [JsonPropertyName("indentSize")] public int? IndentSize { get; init; }
    [JsonPropertyName("newLineBeforeFromClause")] public bool? NewLineBeforeFromClause { get; init; }
    [JsonPropertyName("newLineBeforeWhereClause")] public bool? NewLineBeforeWhereClause { get; init; }
    [JsonPropertyName("newLineBeforeOrderByClause")] public bool? NewLineBeforeOrderByClause { get; init; }
    [JsonPropertyName("newLineBeforeGroupByClause")] public bool? NewLineBeforeGroupByClause { get; init; }
    [JsonPropertyName("newLineBeforeHavingClause")] public bool? NewLineBeforeHavingClause { get; init; }
    [JsonPropertyName("alignClauseBodies")] public bool? AlignClauseBodies { get; init; }
    [JsonPropertyName("includeSemicolons")] public bool? IncludeSemicolons { get; init; }
    [JsonPropertyName("requireNoErrors")] public bool? RequireNoErrors { get; init; }
}

record TokenizeRequest
{
    [JsonPropertyName("sql")] public string? Sql { get; init; }
    [JsonPropertyName("sqlVersion")] public string? SqlVersion { get; init; }
}

class ParseResponse
{
    [JsonPropertyName("success")] public bool Success { get; set; }
    [JsonPropertyName("ast")] public AstNodeDto? Ast { get; set; }
    [JsonPropertyName("errors")] public List<ParseErrorDto> Errors { get; set; } = new();
    [JsonPropertyName("tokens")] public List<TokenDto> Tokens { get; set; } = new();
    [JsonPropertyName("statementCount")] public int StatementCount { get; set; }
}

class FormatResponse
{
    [JsonPropertyName("success")] public bool Success { get; set; }
    [JsonPropertyName("formattedSql")] public string? FormattedSql { get; set; }
    [JsonPropertyName("errors")] public List<ParseErrorDto> Errors { get; set; } = new();
}

class ParseErrorDto
{
    [JsonPropertyName("number")] public int Number { get; set; }
    [JsonPropertyName("message")] public string Message { get; set; } = "";
    [JsonPropertyName("line")] public int Line { get; set; }
    [JsonPropertyName("column")] public int Column { get; set; }
    [JsonPropertyName("offset")] public int Offset { get; set; }
    [JsonPropertyName("severity")] public string Severity { get; set; } = "Error";
}

class TokenDto
{
    [JsonPropertyName("index")] public int Index { get; set; }
    [JsonPropertyName("tokenType")] public string TokenType { get; set; } = "";
    [JsonPropertyName("text")] public string Text { get; set; } = "";
    [JsonPropertyName("line")] public int Line { get; set; }
    [JsonPropertyName("column")] public int Column { get; set; }
    [JsonPropertyName("offset")] public int Offset { get; set; }
    [JsonPropertyName("isKeyword")] public bool IsKeyword { get; set; }
}

class AstNodeDto
{
    [JsonPropertyName("nodeType")] public string NodeType { get; set; } = "";
    [JsonPropertyName("propertyName")] public string? PropertyName { get; set; }
    [JsonPropertyName("startLine")] public int StartLine { get; set; }
    [JsonPropertyName("startColumn")] public int StartColumn { get; set; }
    [JsonPropertyName("startOffset")] public int StartOffset { get; set; }
    [JsonPropertyName("fragmentLength")] public int FragmentLength { get; set; }
    [JsonPropertyName("isList")] public bool IsList { get; set; }
    [JsonPropertyName("properties")] public Dictionary<string, object?> Properties { get; set; } = new();
    [JsonPropertyName("children")] public List<AstNodeDto>? Children { get; set; }
}
