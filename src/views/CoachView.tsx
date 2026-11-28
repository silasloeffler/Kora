import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Clock, Plus, Search, Send, SquarePen, X } from 'lucide-react';
import { CoachMessage, SuggestedPlanPayload } from '../types/kora';
import { KoraBadge, KoraLogo } from '../components/KoraLogo';
import { PageHeader, RichText } from '../components/ui';

interface CoachViewProps {
  messages: CoachMessage[];
  hasGeminiKey: boolean;
  modelName: string;
  isSending: boolean;
  onSendMessage: (prompt: string) => void;
  onStartNewChat: () => void;
  onApplySuggestedPlan: (plan: SuggestedPlanPayload) => void;
  onOpenSettings: () => void;
}

const QUICK_PROMPTS = [
  'Analysiere meine Schwachstellen & Dysbalancen',
  'Erstelle einen 45-Min Express-Plan für heute',
  'Wie passt mein Training heute zu HRV & Schlaf?',
  'Stelle mir eine Reflexionsfrage für heute Abend'
];

function formatMessageTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit'
  });
}

export const CoachView: React.FC<CoachViewProps> = ({
  messages,
  hasGeminiKey,
  modelName,
  isSending,
  onSendMessage,
  onStartNewChat,
  onApplySuggestedPlan,
  onOpenSettings
}) => {
  const [input, setInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [appliedPlanIds, setAppliedPlanIds] = useState<Record<string, boolean>>({});
  const bottomSentinelRef = useRef<HTMLDivElement | null>(null);

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((msg) => {
      const planText = msg.suggestedPlan
        ? `${msg.suggestedPlan.name} ${msg.suggestedPlan.subtitle}`
        : '';
      return `${msg.content} ${planText}`.toLowerCase().includes(q);
    });
  }, [messages, searchQuery]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      bottomSentinelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, isSending, searchQuery]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isSending) return;
    setSearchQuery('');
    onSendMessage(input.trim());
    setInput('');
  };

  const isNewChat = messages.length === 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5">
      <div className="shrink-0">
        <PageHeader
          leading={<KoraBadge size="md" />}
          eyebrow={hasGeminiKey ? `${modelName} • Live Coach` : 'Lokaler Core-Coach'}
          title="Kora Coach"
          action={
            <div className="flex items-center gap-1.5">
              {!isNewChat && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    onStartNewChat();
                  }}
                  aria-label="Neuen Chat starten"
                  title="Neuen Chat starten"
                  className="min-h-[40px] rounded-full liquid-pill px-3 text-[12.5px] font-semibold flex items-center gap-1 cursor-pointer active:scale-95 transition"
                >
                  <SquarePen className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span>Neu</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Automatisierung & Coach-Einstellungen"
                className="min-h-[40px] rounded-full liquid-pill px-3 text-[12.5px] font-semibold flex items-center gap-1.5 cursor-pointer active:scale-95 transition"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    hasGeminiKey ? 'bg-accent' : 'bg-current opacity-40'
                  }`}
                />
                <Clock className="w-3.5 h-3.5 kora-muted shrink-0" />
                <span>{isNewChat ? 'Automatisierung' : 'Auto'}</span>
              </button>
            </div>
          }
        />
      </div>

      {/* Fixed-Viewport Chat Window: Searchable & Internally Scrollable Messages + Pinned Bottom Composer */}
      <div className="flex-1 min-h-0 flex flex-col liquid-glass rounded-[26px] overflow-hidden">
        {!isNewChat && (
          <div className="shrink-0 px-3 pt-2.5 pb-2 border-b kora-hairline-divider">
            <div className="liquid-pill rounded-full min-h-[38px] px-3 flex items-center gap-2">
              <Search className="w-3.5 h-3.5 kora-muted shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nachrichten im Chat durchsuchen..."
                aria-label="Nachrichten im Chat durchsuchen"
                className="flex-1 bg-transparent text-[13px] focus:outline-none min-w-0 [&::-webkit-search-cancel-button]:appearance-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Suche löschen"
                  className="w-6 h-6 rounded-full flex items-center justify-center kora-muted hover:text-[var(--kora-text)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Internally Scrollable Message Feed */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar p-3.5 space-y-3.5">
          {isNewChat && !isSending ? (
            <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-4 gap-3">
              <KoraBadge size="lg" />
              <div className="space-y-1 max-w-[270px]">
                <h2 className="text-[16px] font-semibold tracking-tight">
                  Worüber möchtest du sprechen?
                </h2>
                <p className="text-[12.5px] kora-muted leading-relaxed">
                  Frag Kora zu Training, Schwachstellen, Regeneration oder starte über einen
                  Vorschlag unten.
                </p>
              </div>
            </div>
          ) : (
            <>
              {filteredMessages.map((msg) => {
                const isUser = msg.role === 'user';
                const isProactive = msg.role === 'proactive';
                const timeLabel = formatMessageTime(msg.createdAt);

                if (isUser) {
                  return (
                    <div key={msg.id} className="flex flex-col items-end gap-1">
                      <span className="text-[11px] font-medium kora-muted px-1 tabular-nums">
                        Du • {timeLabel}
                      </span>
                      <div className="max-w-[86%] btn-accent rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-line">
                        <RichText text={msg.content} />
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex items-start gap-2.5">
                    <div className="mt-4 shrink-0">
                      <KoraBadge size="sm" />
                    </div>
                    <div className="flex flex-col items-start gap-1 min-w-0 max-w-[86%]">
                      <span className="text-[11px] font-medium kora-muted px-1 tabular-nums">
                        {isProactive ? 'Kora • Check-in' : 'Kora'} • {timeLabel}
                      </span>
                      <div className="liquid-pill rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-line">
                        <RichText text={msg.content} />

                        {msg.suggestedPlan && (
                          <div className="mt-3 pt-2.5 border-t kora-hairline-divider space-y-2">
                            <p className="font-semibold text-[13.5px]">{msg.suggestedPlan.name}</p>
                            <p className="text-[12.5px] kora-muted">{msg.suggestedPlan.subtitle}</p>
                            <button
                              type="button"
                              onClick={() => {
                                onApplySuggestedPlan(msg.suggestedPlan!);
                                setAppliedPlanIds((prev) => ({ ...prev, [msg.id]: true }));
                              }}
                              className="btn-accent min-h-[40px] px-3.5 py-1.5 rounded-full font-semibold text-xs flex items-center gap-1.5 cursor-pointer active:scale-95 transition"
                            >
                              {appliedPlanIds[msg.id] ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Plan übernommen</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>
                                    In Train übernehmen ({msg.suggestedPlan.exerciseIds.length}{' '}
                                    Übungen)
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {filteredMessages.length === 0 && searchQuery.trim() && (
                <div className="py-10 text-center text-[13px] kora-muted">
                  Keine Nachrichten für „{searchQuery.trim()}“ gefunden.
                </div>
              )}
            </>
          )}

          {isSending && (
            <div className="flex items-start gap-2.5">
              <KoraBadge size="sm" />
              <div className="liquid-pill rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-[13px] kora-muted flex items-center gap-2">
                <KoraLogo className="w-4 h-4 animate-kora-breath" />
                <span>Kora analysiert Trainings- &amp; Gesundheitsdaten...</span>
              </div>
            </div>
          )}

          <div ref={bottomSentinelRef} className="h-px" />
        </div>

        {/* Integrated Bottom Composer (inside fixed-viewport chat card) */}
        <div className="shrink-0 p-2.5 border-t kora-hairline-divider space-y-2">
          {isNewChat && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar kora-scroll-fade">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={isSending}
                  onClick={() => onSendMessage(q)}
                  className="kora-chip shrink-0 rounded-full min-h-[36px] px-3.5 py-1.5 text-xs active:scale-95 transition cursor-pointer disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={handleSend}
            className="liquid-pill rounded-full min-h-[46px] p-1 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Frag Kora zu Training, Schwachstellen oder Schlaf..."
              className="flex-1 bg-transparent px-3.5 py-1.5 text-[14px] focus:outline-none min-w-0"
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              aria-label="Nachricht senden"
              className="btn-accent w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 active:scale-95 transition"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
