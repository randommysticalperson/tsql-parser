export interface Snippet {
  id: string;
  title: string;
  category: string;
  description: string;
  sql: string;
}

export const SNIPPETS: Snippet[] = [
  {
    id: "select-basic",
    title: "Basic SELECT",
    category: "Query",
    description: "Simple SELECT with WHERE and ORDER BY",
    sql: `SELECT
    e.EmployeeID,
    e.FirstName,
    e.LastName,
    d.DepartmentName,
    e.Salary
FROM dbo.Employees AS e
INNER JOIN dbo.Departments AS d
    ON e.DepartmentID = d.DepartmentID
WHERE e.IsActive = 1
    AND e.Salary > 50000
ORDER BY e.LastName ASC, e.FirstName ASC;`,
  },
  {
    id: "cte-recursive",
    title: "Recursive CTE",
    category: "CTE",
    description: "Recursive Common Table Expression for hierarchy traversal",
    sql: `WITH EmployeeHierarchy AS (
    -- Anchor member: top-level managers
    SELECT
        EmployeeID,
        ManagerID,
        FirstName,
        LastName,
        0 AS HierarchyLevel,
        CAST(FirstName + ' ' + LastName AS NVARCHAR(500)) AS HierarchyPath
    FROM dbo.Employees
    WHERE ManagerID IS NULL

    UNION ALL

    -- Recursive member: subordinates
    SELECT
        e.EmployeeID,
        e.ManagerID,
        e.FirstName,
        e.LastName,
        eh.HierarchyLevel + 1,
        CAST(eh.HierarchyPath + ' > ' + e.FirstName + ' ' + e.LastName AS NVARCHAR(500))
    FROM dbo.Employees AS e
    INNER JOIN EmployeeHierarchy AS eh
        ON e.ManagerID = eh.EmployeeID
)
SELECT
    REPLICATE('  ', HierarchyLevel) + FirstName + ' ' + LastName AS EmployeeName,
    HierarchyLevel,
    HierarchyPath
FROM EmployeeHierarchy
ORDER BY HierarchyPath;`,
  },
  {
    id: "window-functions",
    title: "Window Functions",
    category: "Analytics",
    description: "ROW_NUMBER, RANK, LAG, LEAD with PARTITION BY",
    sql: `SELECT
    OrderID,
    CustomerID,
    OrderDate,
    TotalAmount,
    ROW_NUMBER() OVER (
        PARTITION BY CustomerID
        ORDER BY OrderDate DESC
    ) AS RowNum,
    RANK() OVER (
        PARTITION BY CustomerID
        ORDER BY TotalAmount DESC
    ) AS AmountRank,
    LAG(TotalAmount, 1, 0) OVER (
        PARTITION BY CustomerID
        ORDER BY OrderDate
    ) AS PreviousOrderAmount,
    LEAD(TotalAmount, 1, 0) OVER (
        PARTITION BY CustomerID
        ORDER BY OrderDate
    ) AS NextOrderAmount,
    SUM(TotalAmount) OVER (
        PARTITION BY CustomerID
        ORDER BY OrderDate
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS RunningTotal
FROM dbo.Orders
WHERE YEAR(OrderDate) = 2024;`,
  },
  {
    id: "create-table",
    title: "CREATE TABLE",
    category: "DDL",
    description: "Table definition with constraints and indexes",
    sql: `CREATE TABLE dbo.Products (
    ProductID    INT            NOT NULL IDENTITY(1,1),
    ProductCode  VARCHAR(20)    NOT NULL,
    ProductName  NVARCHAR(200)  NOT NULL,
    CategoryID   INT            NOT NULL,
    UnitPrice    DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    StockQty     INT            NOT NULL DEFAULT 0,
    IsActive     BIT            NOT NULL DEFAULT 1,
    CreatedAt    DATETIME2(3)   NOT NULL DEFAULT SYSUTCDATETIME(),
    UpdatedAt    DATETIME2(3)   NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_Products PRIMARY KEY CLUSTERED (ProductID),
    CONSTRAINT UQ_Products_Code UNIQUE (ProductCode),
    CONSTRAINT FK_Products_Category
        FOREIGN KEY (CategoryID)
        REFERENCES dbo.Categories (CategoryID)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT CK_Products_Price CHECK (UnitPrice >= 0),
    CONSTRAINT CK_Products_Stock CHECK (StockQty >= 0)
);

CREATE NONCLUSTERED INDEX IX_Products_Category
    ON dbo.Products (CategoryID, IsActive)
    INCLUDE (ProductName, UnitPrice);`,
  },
  {
    id: "stored-procedure",
    title: "Stored Procedure",
    category: "Programmability",
    description: "Stored procedure with error handling and transactions",
    sql: `CREATE OR ALTER PROCEDURE dbo.usp_TransferFunds
    @FromAccountID  INT,
    @ToAccountID    INT,
    @Amount         DECIMAL(18, 2),
    @TransactionRef NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    -- Validate inputs
    IF @Amount <= 0
        THROW 50001, 'Transfer amount must be positive.', 1;

    IF @FromAccountID = @ToAccountID
        THROW 50002, 'Source and destination accounts must differ.', 1;

    BEGIN TRANSACTION;
    BEGIN TRY
        DECLARE @FromBalance DECIMAL(18, 2);

        SELECT @FromBalance = Balance
        FROM dbo.Accounts WITH (UPDLOCK, ROWLOCK)
        WHERE AccountID = @FromAccountID;

        IF @FromBalance IS NULL
            THROW 50003, 'Source account not found.', 1;

        IF @FromBalance < @Amount
            THROW 50004, 'Insufficient funds.', 1;

        UPDATE dbo.Accounts
        SET Balance = Balance - @Amount,
            UpdatedAt = SYSUTCDATETIME()
        WHERE AccountID = @FromAccountID;

        UPDATE dbo.Accounts
        SET Balance = Balance + @Amount,
            UpdatedAt = SYSUTCDATETIME()
        WHERE AccountID = @ToAccountID;

        INSERT INTO dbo.Transactions
            (FromAccountID, ToAccountID, Amount, Reference, CreatedAt)
        VALUES
            (@FromAccountID, @ToAccountID, @Amount,
             ISNULL(@TransactionRef, NEWID()), SYSUTCDATETIME());

        COMMIT TRANSACTION;
        SELECT 'Transfer completed successfully' AS Result;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH;
END;`,
  },
  {
    id: "pivot",
    title: "PIVOT Query",
    category: "Analytics",
    description: "Dynamic PIVOT for cross-tab reports",
    sql: `-- Static PIVOT: Sales by quarter
SELECT
    ProductName,
    ISNULL([Q1], 0) AS Q1_Sales,
    ISNULL([Q2], 0) AS Q2_Sales,
    ISNULL([Q3], 0) AS Q3_Sales,
    ISNULL([Q4], 0) AS Q4_Sales,
    ISNULL([Q1], 0) + ISNULL([Q2], 0)
        + ISNULL([Q3], 0) + ISNULL([Q4], 0) AS YearTotal
FROM (
    SELECT
        p.ProductName,
        'Q' + CAST(DATEPART(QUARTER, o.OrderDate) AS VARCHAR) AS Quarter,
        od.Quantity * od.UnitPrice AS Revenue
    FROM dbo.OrderDetails AS od
    INNER JOIN dbo.Orders AS o ON od.OrderID = o.OrderID
    INNER JOIN dbo.Products AS p ON od.ProductID = p.ProductID
    WHERE YEAR(o.OrderDate) = 2024
) AS SourceData
PIVOT (
    SUM(Revenue)
    FOR Quarter IN ([Q1], [Q2], [Q3], [Q4])
) AS PivotTable
ORDER BY YearTotal DESC;`,
  },
  {
    id: "merge",
    title: "MERGE Statement",
    category: "DML",
    description: "MERGE (upsert) with INSERT, UPDATE, DELETE branches",
    sql: `MERGE dbo.Products AS target
USING (
    SELECT
        ProductCode,
        ProductName,
        UnitPrice,
        StockQty
    FROM @StagingProducts
) AS source
ON target.ProductCode = source.ProductCode
WHEN MATCHED AND (
    target.ProductName <> source.ProductName
    OR target.UnitPrice <> source.UnitPrice
    OR target.StockQty <> source.StockQty
) THEN
    UPDATE SET
        target.ProductName = source.ProductName,
        target.UnitPrice   = source.UnitPrice,
        target.StockQty    = source.StockQty,
        target.UpdatedAt   = SYSUTCDATETIME()
WHEN NOT MATCHED BY TARGET THEN
    INSERT (ProductCode, ProductName, UnitPrice, StockQty, CreatedAt)
    VALUES (source.ProductCode, source.ProductName,
            source.UnitPrice, source.StockQty, SYSUTCDATETIME())
WHEN NOT MATCHED BY SOURCE AND target.IsActive = 1 THEN
    UPDATE SET
        target.IsActive  = 0,
        target.UpdatedAt = SYSUTCDATETIME()
OUTPUT
    $action AS MergeAction,
    inserted.ProductCode,
    inserted.ProductName;`,
  },
  {
    id: "sql-injection-detection",
    title: "SQL Injection Detection",
    category: "Security",
    description: "Classic injection patterns vs. safe parameterized sp_executesql",
    sql: `-- ============================================================
-- SQL INJECTION: What it looks like in the parse tree
-- ============================================================
-- The parser sees the INJECTED payload as valid T-SQL.
-- Paste each block separately to inspect its AST.
-- ============================================================

-- ① Classic tautology injection
-- Attacker input: username = ' OR '1'='1
-- The resulting string concatenation produces:
SELECT *
FROM   dbo.Users
WHERE  Username = '' OR '1' = '1'  -- always TRUE → returns all rows
  AND  Password = 'anything';

-- ② UNION-based data exfiltration
-- Attacker appends a UNION to harvest data from another table:
SELECT ProductName, Price
FROM   dbo.Products
WHERE  CategoryID = 0
UNION
SELECT Username, PasswordHash   -- injected: dumps credentials
FROM   dbo.Users;

-- ③ Stacked statement / DROP injection
-- Attacker terminates the statement and appends destructive DDL:
SELECT * FROM dbo.Orders WHERE OrderID = 1;
DROP TABLE dbo.Orders;           -- injected second statement

-- ④ Comment-based bypass
-- Attacker uses -- to silence the rest of the original query:
SELECT * FROM dbo.Users
WHERE  Username = 'admin' --' AND Password = 'x';

-- ============================================================
-- THE FIX: Always use sp_executesql with typed parameters.
-- The parser shows @Username as a VariableReference, NOT
-- as raw string data — injection is structurally impossible.
-- ============================================================
DECLARE @sql       NVARCHAR(500);
DECLARE @Username  NVARCHAR(100) = N'admin';   -- user-supplied input
DECLARE @Password  NVARCHAR(100) = N'secret';

SET @sql = N'
    SELECT UserID, Username, Email
    FROM   dbo.Users
    WHERE  Username = @p_Username
      AND  Password = @p_Password';

EXEC sp_executesql
    @sql,
    N'@p_Username NVARCHAR(100), @p_Password NVARCHAR(100)',
    @p_Username = @Username,
    @p_Password = @Password;`,
  },
  {
    id: "sql-injection-legitimate",
    title: "Dynamic SQL — Legitimate Use",
    category: "Security",
    description: "Ethical dynamic SQL: optional filters, schema inspection, search procs",
    sql: `-- ============================================================
-- LEGITIMATE USES OF DYNAMIC SQL (not for harm)
-- ============================================================
-- Dynamic SQL is a valid and powerful T-SQL feature when used
-- responsibly.  Every example below uses sp_executesql with
-- parameters — the input is NEVER concatenated as raw text.
-- ============================================================

-- ① Optional / conditional WHERE filters
-- A search procedure where any parameter can be NULL (omitted).
CREATE OR ALTER PROCEDURE dbo.usp_SearchProducts
    @Name       NVARCHAR(200) = NULL,
    @CategoryID INT           = NULL,
    @MinPrice   DECIMAL(10,2) = NULL,
    @MaxPrice   DECIMAL(10,2) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @sql    NVARCHAR(MAX);
    DECLARE @params NVARCHAR(MAX);

    SET @sql = N'
        SELECT ProductID, ProductName, CategoryID, UnitPrice
        FROM   dbo.Products
        WHERE  IsActive = 1';

    -- Each clause is appended only when the parameter is supplied.
    -- The VALUES are always bound as parameters — never concatenated.
    IF @Name IS NOT NULL
        SET @sql += N' AND ProductName LIKE @p_Name';

    IF @CategoryID IS NOT NULL
        SET @sql += N' AND CategoryID = @p_CategoryID';

    IF @MinPrice IS NOT NULL
        SET @sql += N' AND UnitPrice >= @p_MinPrice';

    IF @MaxPrice IS NOT NULL
        SET @sql += N' AND UnitPrice <= @p_MaxPrice';

    SET @sql += N' ORDER BY ProductName;';

    SET @params = N'
        @p_Name       NVARCHAR(200),
        @p_CategoryID INT,
        @p_MinPrice   DECIMAL(10,2),
        @p_MaxPrice   DECIMAL(10,2)';

    EXEC sp_executesql @sql, @params,
        @p_Name       = @Name,
        @p_CategoryID = @CategoryID,
        @p_MinPrice   = @MinPrice,
        @p_MaxPrice   = @MaxPrice;
END;

-- ② Schema / metadata inspection (DBA tooling)
-- Dynamically query sys.columns for any table name.
-- The table name is validated against sys.objects first —
-- never blindly concatenated from user input.
DECLARE @TableName SYSNAME = N'Products';   -- comes from a trusted source
DECLARE @SchemaName SYSNAME = N'dbo';

-- Validate the table exists before using its name in SQL
IF NOT EXISTS (
    SELECT 1 FROM sys.tables t
    JOIN   sys.schemas s ON t.schema_id = s.schema_id
    WHERE  t.name = @TableName AND s.name = @SchemaName
)
    THROW 50010, 'Table not found — aborting dynamic query.', 1;

-- Safe: object_id() resolves the name, no string concat in WHERE
SELECT
    c.column_id,
    c.name          AS ColumnName,
    tp.name         AS DataType,
    c.max_length,
    c.is_nullable,
    c.is_identity
FROM sys.columns  AS c
JOIN sys.types    AS tp ON c.user_type_id = tp.user_type_id
WHERE c.object_id = OBJECT_ID(QUOTENAME(@SchemaName) + '.' + QUOTENAME(@TableName))
ORDER BY c.column_id;

-- ③ Automated index maintenance (DBA script)
-- QUOTENAME() safely brackets the object name,
-- preventing any injected brackets or special chars.
DECLARE @IndexSQL  NVARCHAR(MAX) = N'';

SELECT @IndexSQL += N'
    ALTER INDEX ' + QUOTENAME(i.name)
    + N' ON ' + QUOTENAME(SCHEMA_NAME(t.schema_id))
    + N'.' + QUOTENAME(t.name)
    + N' REBUILD WITH (ONLINE = ON);'
FROM sys.indexes  AS i
JOIN sys.tables   AS t ON i.object_id = t.object_id
WHERE i.type > 0                          -- skip heaps
  AND i.is_disabled = 0
  AND t.is_ms_shipped = 0;

-- Inspect the generated SQL before running it:
PRINT @IndexSQL;
-- EXEC sp_executesql @IndexSQL;  -- uncomment to execute`,
  },
  {
    id: "error-example",
    title: "Syntax Error Example",
    category: "Errors",
    description: "SQL with intentional syntax errors to test error reporting",
    sql: `-- This query has intentional syntax errors
SELECT id name  -- missing comma
FROM dbo.Users
WHER id = 1    -- typo: WHER instead of WHERE
ORDER id;      -- missing BY`,
  },
];

export const SNIPPET_CATEGORIES = Array.from(new Set(SNIPPETS.map((s) => s.category)));
