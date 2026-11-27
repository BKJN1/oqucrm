import { getTranslations } from "next-intl/server";
import { CheckIcon, MinusIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

// Mirrors the RLS policies in supabase/migrations/20261127000001_core.sql.
// Columns: admin, head, manager.
const ROWS: { key: string; allowed: [boolean, boolean, boolean] }[] = [
  { key: "ownData", allowed: [true, true, true] },
  { key: "allData", allowed: [true, true, false] },
  { key: "deleteRecords", allowed: [true, true, false] },
  { key: "tagsTemplates", allowed: [true, true, false] },
  { key: "stagesCourses", allowed: [true, false, false] },
  { key: "users", allowed: [true, false, false] },
  { key: "orgAudit", allowed: [true, false, false] },
];

/** Read-only permission matrix: which role can do what. */
export async function RoleMatrix() {
  const t = await getTranslations("admin.matrix");
  const tr = await getTranslations("enums.role");
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">{t("permission")}</TableHead>
              {(["admin", "head", "manager"] as const).map((r) => (
                <TableHead key={r} className="text-center">{tr(r)}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {ROWS.map((row) => (
              <TableRow key={row.key}>
                <TableCell className="pl-4 whitespace-normal">{t(`rows.${row.key}`)}</TableCell>
                {row.allowed.map((ok, i) => (
                  <TableCell key={i} className="text-center">
                    {ok ? (
                      <CheckIcon className="mx-auto size-4 text-green-600" aria-label="yes" />
                    ) : (
                      <MinusIcon className="mx-auto size-4 text-muted-foreground/50" aria-label="no" />
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
