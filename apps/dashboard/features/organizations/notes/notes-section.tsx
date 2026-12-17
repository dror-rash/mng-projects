import { formatDateTime, type Locale } from "@repo/i18n";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import { useTranslations } from "next-intl";

import { deleteNoteAction } from "./actions";
import { NoteForm } from "./note-form";

type Note = { id: string; body: string; createdAt: Date; authorName: string | null };

/**
 * The customer's notes, newest first, stamped in `locale` and UTC (time-zone item parked in task 010); `readOnly`
 * (auditors) lists them without the forms. Its text comes from the `notes` messages, its form's from `noteForm`.
 */
export function NotesSection({
  customerId,
  notes,
  readOnly = false,
  locale,
}: {
  customerId: string;
  notes: Note[];
  readOnly?: boolean;
  locale: Locale;
}) {
  const t = useTranslations("notes");
  return (
    <section aria-labelledby="notes-heading">
      <Card>
        <CardHeader>
          <CardTitle id="notes-heading" className="text-base">{t("heading")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {!readOnly && <NoteForm customerId={customerId} />}
          {notes.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <ol className="space-y-4 border-t pt-4">
              {notes.map((note) => (
                <li key={note.id} className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <time dateTime={note.createdAt.toISOString()} className="text-xs text-muted-foreground">
                      {t("at", { time: formatDateTime(note.createdAt, locale) })}
                    </time>
                    {note.authorName && (
                      <span className="text-xs text-muted-foreground">
                        {" "}
                        {t.rich("by", { name: note.authorName, bdi: (chunks) => <bdi>{chunks}</bdi> })}
                      </span>
                    )}
                    <p dir="auto" className="whitespace-pre-wrap text-sm">{note.body}</p>
                  </div>
                  {!readOnly && (
                    <form action={deleteNoteAction}>
                      <input type="hidden" name="customerId" value={customerId} />
                      <input type="hidden" name="noteId" value={note.id} />
                      <Button type="submit" variant="ghost" size="sm">
                        {t.rich("delete", {
                          time: formatDateTime(note.createdAt, locale),
                          hidden: (chunks) => <span className="sr-only">{chunks}</span>,
                        })}
                      </Button>
                    </form>
                  )}
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
