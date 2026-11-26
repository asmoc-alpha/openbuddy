import type { ValidationIssue } from "@openbuddy/core/client";
import { Badge } from "@openbuddy/ui/components/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@openbuddy/ui/components/card";

export function ValidationBanner({
  title,
  issues,
}: {
  title: string;
  issues: ValidationIssue[];
}) {
  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {title}
          <Badge tone="danger" appearance="tinted" size="sm">
            {issues.length} 个问题
          </Badge>
        </CardTitle>
        <CardDescription>
          校验链未通过,工作台保持原样。修复数据后刷新即可。
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-1">
          {issues.map((issue, index) => (
            <li
              key={`${issue.code}-${index}`}
              className="rounded-md bg-destructive/5 px-3 py-1.5 text-xs leading-relaxed"
            >
              <span className="font-mono font-medium text-destructive">
                {issue.code}
              </span>{" "}
              <span className="font-mono text-muted-foreground">
                {issue.path}
              </span>
              <p className="mt-0.5 text-secondary-foreground">{issue.message}</p>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
