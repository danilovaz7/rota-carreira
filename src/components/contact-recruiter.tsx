"use client";

import { useState } from "react";
import { Check, Copy, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Application, JobProfile } from "@/types/job-hunt";
import {
  CONNECTION_NOTE_MAX,
  buildConnectionNote,
  buildRecruiterMessage,
  buildRecruiterSearches,
  hasCompany,
} from "@/lib/recruiter-outreach";

type Props = {
  app: Application;
  profile: JobProfile;
  onMarkContacted: (contacted: boolean) => void;
};

/**
 * Prepara o contato com alguém da empresa: abre a busca de pessoas no LinkedIn
 * e deixa as mensagens prontas para copiar. Quem envia é você.
 */
export function ContactRecruiter({ app, profile, onMarkContacted }: Props) {
  const [copied, setCopied] = useState<"note" | "message" | null>(null);
  const note = buildConnectionNote(profile, app);
  const message = buildRecruiterMessage(profile, app);
  const searches = hasCompany(app) ? buildRecruiterSearches(app, profile) : [];

  async function copy(text: string, which: "note" | "message") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      window.setTimeout(() => setCopied(null), 1800);
    } catch {
      // sem permissão de área de transferência: o texto continua selecionável
    }
  }

  return (
    <div className="space-y-4 rounded-xl border bg-muted/30 p-3 sm:p-4">
      <div className="space-y-2">
        <p className="text-sm font-medium">1. Ache uma pessoa da empresa</p>
        {searches.length ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {searches.map((s) => (
              <a
                key={s.id}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-2 rounded-lg border bg-background p-3 text-sm transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <Search className="mt-0.5 size-4 shrink-0 text-primary" />
                <span className="min-w-0">
                  <span className="block font-medium">{s.label}</span>
                  <span className="block text-xs text-muted-foreground">{s.hint}</span>
                </span>
              </a>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Esta vaga está sem o nome da empresa. Procure no LinkedIn por &quot;recrutador&quot; + o nome dela.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Prefira quem trabalha com recrutamento de tecnologia ou quem lidera o time da vaga.
        </p>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium">2. Convite com nota</p>
          <span className="text-xs tabular-nums text-muted-foreground">
            {note.length}/{CONNECTION_NOTE_MAX}
          </span>
        </div>
        <p className="rounded-lg border bg-background p-3 text-sm whitespace-pre-wrap select-all">{note}</p>
        <Button type="button" variant="outline" className="h-10 w-full gap-1.5 sm:w-auto" onClick={() => copy(note, "note")}>
          {copied === "note" ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied === "note" ? "Copiada" : "Copiar nota"}
        </Button>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">3. Mensagem depois que a pessoa aceitar (ou por e-mail)</p>
        <p className="rounded-lg border bg-background p-3 text-sm whitespace-pre-wrap select-all">{message}</p>
        <Button type="button" variant="outline" className="h-10 w-full gap-1.5 sm:w-auto" onClick={() => copy(message, "message")}>
          {copied === "message" ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied === "message" ? "Copiada" : "Copiar mensagem"}
        </Button>
      </div>

      <div className="flex flex-col gap-2 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">
          O LinkedIn limita convites com nota no plano grátis. Se acabar, conecte sem nota e mande a mensagem quando aceitarem.
        </p>
        <Button
          type="button"
          className="h-10 shrink-0 gap-1.5"
          variant={app.contactedAt ? "outline" : "default"}
          onClick={() => onMarkContacted(!app.contactedAt)}
        >
          <Check className="size-4" />
          {app.contactedAt ? "Desmarcar contato" : "Marcar como contatado"}
        </Button>
      </div>
    </div>
  );
}
