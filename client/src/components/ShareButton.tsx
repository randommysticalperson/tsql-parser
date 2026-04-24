import { useState } from "react";
import { Share2, Check, Link } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { toast } from "sonner";
import { buildShareUrl } from "@/lib/permalink";

interface ShareButtonProps {
  sql: string;
  version: string;
  className?: string;
}

export function ShareButton({ sql, version, className }: ShareButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const url = buildShareUrl({ sql, version });
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied!", {
        description: "Share this URL to let others open the same query.",
        duration: 3000,
        icon: <Link className="w-4 h-4" />,
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for browsers that block clipboard access
      const textarea = document.createElement("textarea");
      textarea.value = url;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      toast.success("Link copied!", {
        description: "Share this URL to let others open the same query.",
        duration: 3000,
      });
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleShare}
          className={`gap-1.5 text-xs font-medium transition-all ${
            copied
              ? "text-emerald-400 hover:text-emerald-400"
              : "text-muted-foreground hover:text-foreground"
          } ${className ?? ""}`}
          aria-label="Copy shareable link"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5" />
          ) : (
            <Share2 className="w-3.5 h-3.5" />
          )}
          <span className="hidden sm:inline">{copied ? "Copied!" : "Share"}</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="text-xs">
        Copy shareable link to this query
      </TooltipContent>
    </Tooltip>
  );
}
