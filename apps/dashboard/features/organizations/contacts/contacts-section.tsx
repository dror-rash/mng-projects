import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import { ContactRow } from "@repo/ui/contact-row";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { removeContactAction } from "./actions";
import { primaryFirst } from "./contact-order";
import { ContactForm } from "./contact-form";
import { MakePrimaryForm } from "./make-primary-form";

type Contact = { id: string; name: string; role: string | null; phone: string | null; email: string | null };

/**
 * The customer's contacts; `readOnly` (auditors) lists them without the forms. Its text comes from the `contacts`
 * messages, and its forms' from `contacts` and `contactForm`: the page wraps it in `ClientMessages` with both.
 */
export function ContactsSection({
  customerId,
  contacts,
  primaryContactId,
  readOnly = false,
}: {
  customerId: string;
  contacts: Contact[];
  primaryContactId: string | null;
  readOnly?: boolean;
}) {
  const t = useTranslations("contacts");
  const hidden = (chunks: React.ReactNode) => <span className="sr-only">{chunks}</span>;
  return (
    <section aria-labelledby="contacts-heading">
      <Card>
        <CardHeader>
          <CardTitle id="contacts-heading" className="text-base">{t("heading")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {contacts.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="divide-y">
              {primaryFirst(contacts, primaryContactId).map((c) => (
                <ContactRow
                  key={c.id}
                  name={c.name}
                  role={c.role}
                  email={c.email}
                  phone={c.phone}
                  primary={c.id === primaryContactId}
                  primaryLabel={t("primary")}
                  actions={
                    readOnly ? undefined : (
                      <>
                        {c.id !== primaryContactId && <MakePrimaryForm customerId={customerId} contact={c} />}
                        <Button asChild variant="ghost" size="sm">
                          <Link href={`/customers/${customerId}/contacts/${c.id}/edit`}>
                            {t.rich("edit", { name: c.name, hidden })}
                          </Link>
                        </Button>
                        <form action={removeContactAction}>
                          <input type="hidden" name="customerId" value={customerId} />
                          <input type="hidden" name="contactId" value={c.id} />
                          <Button type="submit" variant="ghost" size="sm">
                            {t.rich("remove", { name: c.name, hidden })}
                          </Button>
                        </form>
                      </>
                    )
                  }
                />
              ))}
            </ul>
          )}
          {!readOnly && (
            <div className="space-y-2 border-t pt-4">
              <h3 className="text-sm font-medium">{t("addHeading")}</h3>
              <ContactForm owner={{ kind: "customer", id: customerId }} />
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
