import {useEffect, useRef, useState} from 'react';
import {useFetcher, useParams} from '@remix-run/react';

import {IconChat, IconClose} from '~/components/Icon';

type ChatRole = 'assistant' | 'user';

type ChatMessage = {
  id: string;
  role: ChatRole;
  text: string;
};

type ChatResponse = {
  reply?: {
    id: string;
    text: string;
  };
  error?: string;
};

const starterMessage: ChatMessage = {
  id: 'starter-message',
  role: 'assistant',
  text: 'Hi, welcome in. Ask about orders, shipping, returns, or product help.',
};

export function LiveChatWidget() {
  const params = useParams();
  const fetcher = useFetcher<ChatResponse>();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([starterMessage]);
  const [lastReplyId, setLastReplyId] = useState<string | null>(null);

  const action = params.locale
    ? `/${params.locale}/api/live-chat`
    : '/api/live-chat';

  useEffect(() => {
    const reply = fetcher.data?.reply;
    if (!reply || reply.id === lastReplyId) return;

    setMessages((current) => [
      ...current,
      {
        id: reply.id,
        role: 'assistant',
        text: reply.text,
      },
    ]);
    setLastReplyId(reply.id);
    setIsOpen(true);
  }, [fetcher.data, lastReplyId]);

  useEffect(() => {
    const error = fetcher.data?.error;
    if (!error) return;

    const nextErrorId = `assistant-error-${Date.now()}`;
    if (nextErrorId === lastReplyId) return;

    setMessages((current) => [
      ...current,
      {
        id: nextErrorId,
        role: 'assistant',
        text: error,
      },
    ]);
    setLastReplyId(nextErrorId);
    setIsOpen(true);
  }, [fetcher.data, lastReplyId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({behavior: 'smooth'});
  }, [messages, isOpen]);

  const handleSubmit = () => {
    const text = draft.trim();
    if (!text || fetcher.state !== 'idle') return;

    const nextUserMessage = {
      id: `user-${Date.now()}`,
      role: 'user' as const,
      text,
    };

    const nextMessages = [...messages, nextUserMessage];
    setMessages(nextMessages);
    setDraft('');
    setIsOpen(true);

    fetcher.submit(
      {
        message: text,
        history: JSON.stringify(
          nextMessages.slice(-6).map(({role, text}) => ({role, text})),
        ),
      },
      {
        method: 'post',
        action,
      },
    );
  };

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[70] flex items-end justify-end sm:bottom-6 sm:right-6">
      <div className="pointer-events-auto flex flex-col items-end gap-3">
        {isOpen ? (
          <section className="w-[calc(100vw-2rem)] max-w-[24rem] overflow-hidden rounded-[1.5rem] border border-primary/10 bg-contrast text-primary shadow-2xl">
            <div className="flex items-start justify-between gap-4 bg-primary px-5 py-4 text-contrast">
              <div>
                <p className="text-sm uppercase tracking-[0.18em] opacity-70">
                  AI Shopping Help
                </p>
                <h2 className="mt-1 text-lg font-semibold">Support assistant</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 transition hover:bg-white/20"
                aria-label="Close chat"
              >
                <IconClose className="h-4 w-4" stroke="currentColor" />
              </button>
            </div>

            <div className="max-h-[22rem] space-y-4 overflow-y-auto bg-gradient-to-b from-primary/5 via-transparent to-transparent px-4 py-4">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${
                    message.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 ${
                      message.role === 'user'
                        ? 'rounded-br-md bg-primary text-contrast'
                        : 'rounded-bl-md border border-primary/10 bg-white shadow-sm'
                    }`}
                  >
                    {message.text}
                  </div>
                </div>
              ))}

              {fetcher.state !== 'idle' ? (
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-bl-md border border-primary/10 bg-white px-4 py-3 text-sm shadow-sm">
                    Typing...
                  </div>
                </div>
              ) : null}
              <div ref={messagesEndRef} />
            </div>

            <div className="border-t border-primary/10 bg-white p-4">
              <div className="mb-3 flex flex-wrap gap-2">
                {['Show black dress', 'Shipping time', 'Return policy'].map(
                  (prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => setDraft(prompt)}
                      className="rounded-full border border-primary/10 px-3 py-1 text-xs font-medium transition hover:bg-primary hover:text-contrast"
                    >
                      {prompt}
                    </button>
                  ),
                )}
              </div>

              <div className="flex items-end gap-3">
                <textarea
                  rows={1}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      handleSubmit();
                    }
                  }}
                  placeholder="Type your message..."
                  className="min-h-[3rem] flex-1 resize-none rounded-2xl border border-primary/15 bg-contrast px-4 py-3 text-sm outline-none transition focus:border-primary/40"
                />
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={!draft.trim() || fetcher.state !== 'idle'}
                  className="inline-flex min-h-[3rem] items-center justify-center rounded-2xl bg-primary px-5 text-sm font-medium text-contrast transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Send
                </button>
              </div>
            </div>
          </section>
        ) : null}

        <button
          type="button"
          onClick={() => setIsOpen((current) => !current)}
          className="flex h-14 items-center gap-3 rounded-full bg-primary px-5 text-contrast shadow-2xl transition hover:translate-y-[-1px] hover:opacity-95"
          aria-expanded={isOpen}
          aria-label={isOpen ? 'Close live chat' : 'Open live chat'}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10">
            {isOpen ? (
              <IconClose className="h-4 w-4" stroke="currentColor" />
            ) : (
              <IconChat className="h-5 w-5" stroke="currentColor" />
            )}
          </span>
          <span className="pr-1 text-sm font-medium">Chat with us</span>
        </button>
      </div>
    </div>
  );
}
