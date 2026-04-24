/**
 * safeRewrite.ts
 *
 * Produces a canonical "safe version" of the SQL Injection Detection snippet —
 * the concatenated-string attack patterns rewritten as properly parameterized
 * sp_executesql calls.  The diff view compares the dangerous original against
 * this safe rewrite line-by-line.
 */

export interface DiffLine {
  type: "removed" | "added" | "context" | "separator";
  lineNo: number | null;
  safeLineNo: number | null;
  text: string;
}

/** The dangerous (injectable) version — extracted from the snippet */
export const DANGEROUS_SQL = `-- ① Classic tautology injection
-- Attacker input: username = ' OR '1'='1
-- The resulting string concatenation produces:
DECLARE @username NVARCHAR(100) = N'admin'' OR ''1''=''1';
DECLARE @password NVARCHAR(100) = N'anything';
DECLARE @sql NVARCHAR(500);

-- DANGEROUS: user input concatenated directly into SQL string
SET @sql = N'SELECT * FROM dbo.Users WHERE Username = ''' + @username
         + N''' AND Password = ''' + @password + N'''';

EXEC(@sql);   -- attacker controls the query structure

-- ② UNION-based exfiltration via concatenation
DECLARE @categoryId NVARCHAR(20) = N'0 UNION SELECT Username, PasswordHash FROM dbo.Users--';

SET @sql = N'SELECT ProductName, Price FROM dbo.Products WHERE CategoryID = ' + @categoryId;
EXEC(@sql);   -- dumps credentials alongside products

-- ③ Stacked statement injection
DECLARE @orderId NVARCHAR(20) = N'1; DROP TABLE dbo.Orders--';

SET @sql = N'SELECT * FROM dbo.Orders WHERE OrderID = ' + @orderId;
EXEC(@sql);   -- destroys the Orders table

-- ④ Comment-based bypass
DECLARE @user NVARCHAR(100) = N'admin''--';

SET @sql = N'SELECT * FROM dbo.Users WHERE Username = ''' + @user
         + N''' AND Password = ''secret''';
EXEC(@sql);   -- password check is commented out`;

/** The safe rewrite using sp_executesql with typed parameters */
export const SAFE_SQL = `-- ① Safe: typed parameter — tautology injection impossible
-- @p_Username is bound as NVARCHAR data, never as SQL structure.
DECLARE @username NVARCHAR(100) = N'admin'' OR ''1''=''1';
DECLARE @password NVARCHAR(100) = N'anything';
DECLARE @sql NVARCHAR(500);

-- SAFE: user input passed as a typed parameter, not concatenated
SET @sql = N'SELECT * FROM dbo.Users WHERE Username = @p_Username
         AND Password = @p_Password';

EXEC sp_executesql @sql,
    N'@p_Username NVARCHAR(100), @p_Password NVARCHAR(100)',
    @p_Username = @username,
    @p_Password = @password;  -- injection string is treated as literal data

-- ② Safe: UNION exfiltration impossible with typed INT parameter
DECLARE @categoryId INT = 1;   -- strongly typed: cannot hold SQL keywords

SET @sql = N'SELECT ProductName, Price FROM dbo.Products WHERE CategoryID = @p_CatID';
EXEC sp_executesql @sql,
    N'@p_CatID INT',
    @p_CatID = @categoryId;    -- UNION keyword cannot fit in an INT

-- ③ Safe: stacked statements impossible — parameter is typed INT
DECLARE @orderId INT = 1;      -- INT cannot contain semicolons or DDL

SET @sql = N'SELECT * FROM dbo.Orders WHERE OrderID = @p_OrderID';
EXEC sp_executesql @sql,
    N'@p_OrderID INT',
    @p_OrderID = @orderId;     -- DROP TABLE cannot be injected via an INT

-- ④ Safe: comment-based bypass impossible — value is bound data
DECLARE @user NVARCHAR(100) = N'admin''--';

SET @sql = N'SELECT * FROM dbo.Users WHERE Username = @p_User
         AND Password = @p_Pass';
EXEC sp_executesql @sql,
    N'@p_User NVARCHAR(100), @p_Pass NVARCHAR(100)',
    @p_User = @user,
    @p_Pass = N'secret';       -- the -- is data, not a SQL comment`;

/**
 * Compute a simple line-level diff between two SQL strings.
 * Returns an array of DiffLine objects suitable for rendering.
 *
 * Strategy: split both into lines, then use a greedy LCS-based diff
 * to produce removed/added/context hunks.
 */
export function computeDiff(original: string, safe: string): DiffLine[] {
  const origLines = original.split("\n");
  const safeLines = safe.split("\n");

  // Build LCS table
  const m = origLines.length;
  const n = safeLines.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (origLines[i - 1].trimEnd() === safeLines[j - 1].trimEnd()) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  // Backtrack to produce edit script
  type Edit = { type: "context" | "removed" | "added"; origIdx: number | null; safeIdx: number | null; text: string };
  const edits: Edit[] = [];
  let i = m, j = n;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && origLines[i - 1].trimEnd() === safeLines[j - 1].trimEnd()) {
      edits.push({ type: "context", origIdx: i, safeIdx: j, text: origLines[i - 1] });
      i--; j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      edits.push({ type: "added", origIdx: null, safeIdx: j, text: safeLines[j - 1] });
      j--;
    } else {
      edits.push({ type: "removed", origIdx: i, safeIdx: null, text: origLines[i - 1] });
      i--;
    }
  }

  edits.reverse();

  // Collapse long context runs (show max 3 context lines around changes)
  const CONTEXT_LINES = 3;
  const result: DiffLine[] = [];
  let lastChangeIdx = -1;

  // First pass: mark which context lines are near changes
  const nearChange = new Array(edits.length).fill(false);
  for (let k = 0; k < edits.length; k++) {
    if (edits[k].type !== "context") {
      for (let d = Math.max(0, k - CONTEXT_LINES); d <= Math.min(edits.length - 1, k + CONTEXT_LINES); d++) {
        nearChange[d] = true;
      }
    }
  }

  let skipping = false;
  for (let k = 0; k < edits.length; k++) {
    const edit = edits[k];
    if (edit.type === "context" && !nearChange[k]) {
      if (!skipping) {
        result.push({ type: "separator", lineNo: null, safeLineNo: null, text: "···" });
        skipping = true;
      }
      continue;
    }
    skipping = false;
    result.push({
      type: edit.type,
      lineNo: edit.origIdx,
      safeLineNo: edit.safeIdx,
      text: edit.text,
    });
  }

  return result;
}

/** Check whether a snippet is the injection snippet (by id) */
export function isInjectionSnippet(snippetId: string): boolean {
  return snippetId === "sql-injection-detection";
}
