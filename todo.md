# T-SQL Parser — Project TODO

## Backend (.NET SqlScriptDOM API)
- [x] Create .NET 8 Web API project at `dotnet-api/`
- [x] Add Microsoft.SqlServer.TransactSql.ScriptDom NuGet package (v180.6.0)
- [x] Implement `/parse` endpoint: parse T-SQL, return AST + errors + tokens
- [x] Implement `/format` endpoint: format/pretty-print T-SQL via ScriptGenerator
- [x] Support SQL Server version selector (2008–2022+) in parse/format endpoints
- [x] Serialize AST nodes recursively into JSON tree structure
- [x] Return parse errors with line, column, message, severity
- [x] Return token list with type, text, line, column, offset
- [x] Implement `/health` endpoint returning status and ScriptDOM version

## Node.js / tRPC Bridge
- [x] Add tRPC procedure `tsql.parse` that proxies to .NET API
- [x] Add tRPC procedure `tsql.format` that proxies to .NET API
- [x] Add tRPC procedure `tsql.health` for API status
- [x] Start .NET API as a child process from Express server startup
- [x] Handle .NET API startup/health check gracefully

## Frontend — Core Layout
- [x] Design dark-themed, elegant layout with top nav and two-panel split
- [x] SQL Server version selector dropdown (2008–2022+)
- [x] Example snippets library panel/drawer with quick-load buttons (8 snippets)
- [x] Copy-to-clipboard functionality for all output panels
- [x] Status bar with statement count, token count, version info
- [x] API health indicator in header

## Frontend — SQL Editor
- [x] Integrate CodeMirror 6 with MSSQL syntax highlighting
- [x] Parse-on-demand button + keyboard shortcut (Ctrl+Enter)
- [x] Line numbers, bracket matching, fold gutter
- [x] Show parse error panel below editor

## Frontend — AST Tree View
- [x] Interactive collapsible tree component for AST nodes
- [x] Node type badges with color coding by node category
- [x] Expand/collapse all controls
- [x] Inline property display per node

## Frontend — Token List
- [x] Scrollable token list with type, text, line, column
- [x] Color-coded token type badges
- [x] Filter/search tokens by type or text
- [x] Category filter (Keywords, Identifiers, Literals, etc.)
- [x] Hide whitespace toggle

## Frontend — Formatter Output
- [x] Formatted SQL output panel with syntax highlighting
- [x] Copy-to-clipboard button
- [x] Apply formatted SQL back to editor
- [x] Format options popover (casing, indent, newlines, semicolons)

## Frontend — Error Panel
- [x] Parse errors list with line, column, message, severity
- [x] Visual severity indicators (error/warning)
- [x] Success state with statement count

## Testing
- [x] Vitest tests for tRPC tsql.parse procedure (6 tests)
- [x] Vitest tests for tRPC tsql.format procedure (4 tests)
- [x] Vitest tests for tRPC tsql.health procedure (3 tests)
- [x] All 14 tests pass

## Final
- [x] Save checkpoint

## New Snippets
- [x] Add "SQL Injection Detection" snippet showing classic injection patterns and sp_executesql safe parameterization
- [x] Add "SQL Injection — Legitimate Use" snippet showing ethical/benign dynamic SQL (search proc, schema inspection)

## Bug Fixes (Production)
- [x] Fix Google Fonts not loading (Inter + JetBrains Mono were inside a comment block in index.html)
- [x] Fix CodeMirror editor layout garbled in production (caused by missing font metrics)
- [x] Fix .NET API launcher: was calling `dotnet <native-binary>` (invalid) — now runs native binary directly
- [x] Fix .NET API not starting in production: launcher now auto-installs .NET 8 runtime if missing

## Permalink Feature
- [x] Implement permalink encoding/decoding utility (base64url compress SQL + version into URL hash)
- [x] Share button in toolbar — copies permalink to clipboard with toast confirmation
- [x] Auto-load SQL + version from URL hash on page open
- [x] Update URL hash silently when user parses (so browser back/forward works)
- [x] Write vitest tests for the permalink encode/decode utility

## AST Search Feature
- [x] Implement astSearch utility: walk AST tree, match node types by query, collect matching node IDs and ancestor paths
- [x] Add search box to AstTreeView panel with match count badge and clear button
- [x] Auto-expand all ancestor nodes of matching results when a search is active
- [x] Highlight matching text in node type labels
- [x] Show "no results" empty state when search yields nothing
- [x] Write vitest tests for the astSearch walk/match logic

## Security Snippets Expansion & Safe Version Diff
- [x] Add "EXECUTE AS / Ownership Chaining" security snippet
- [x] Add "Row-Level Security (CREATE SECURITY POLICY)" snippet
- [x] Add "DENY / REVOKE Permission Auditing" snippet
- [x] Build SafeVersionDiff component: side-by-side diff of dangerous vs sp_executesql rewrite
- [x] Add "Safe version" button to the SQL Injection Detection snippet in SnippetsDrawer
- [x] Wire SafeVersionDiff to load in a modal/sheet when "Safe version" is clicked
- [x] Write vitest tests for the safe-version rewrite logic
