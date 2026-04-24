import { Server } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const SQL_VERSIONS = [
  { value: "2022", label: "SQL Server 2022", sublabel: "SQL 16 (160)" },
  { value: "2019", label: "SQL Server 2019", sublabel: "SQL 15 (150)" },
  { value: "2017", label: "SQL Server 2017", sublabel: "SQL 14 (140)" },
  { value: "2016", label: "SQL Server 2016", sublabel: "SQL 13 (130)" },
  { value: "2014", label: "SQL Server 2014", sublabel: "SQL 12 (120)" },
  { value: "2012", label: "SQL Server 2012", sublabel: "SQL 11 (110)" },
  { value: "2008R2", label: "SQL Server 2008 R2", sublabel: "SQL 10.5 (100)" },
  { value: "2008", label: "SQL Server 2008", sublabel: "SQL 10 (80)" },
] as const;

export type SqlVersion = (typeof SQL_VERSIONS)[number]["value"];

interface VersionSelectorProps {
  value: SqlVersion;
  onChange: (value: SqlVersion) => void;
}

export function VersionSelector({ value, onChange }: VersionSelectorProps) {
  const selected = SQL_VERSIONS.find((v) => v.value === value);

  return (
    <Select value={value} onValueChange={(v) => onChange(v as SqlVersion)}>
      <SelectTrigger className="h-8 w-[180px] text-xs bg-transparent border-border gap-1.5 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors">
        <Server className="w-3.5 h-3.5 text-primary shrink-0" />
        <SelectValue>
          <span className="truncate">{selected?.label ?? "SQL Server 2022"}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent className="bg-popover border-border">
        {SQL_VERSIONS.map((version) => (
          <SelectItem
            key={version.value}
            value={version.value}
            className="text-xs cursor-pointer"
          >
            <div className="flex flex-col">
              <span className="font-medium">{version.label}</span>
              <span className="text-muted-foreground text-[10px]">{version.sublabel}</span>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
