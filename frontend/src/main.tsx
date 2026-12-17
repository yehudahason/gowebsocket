import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const field =
  "min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm outline-none placeholder:text-slate-500 focus:border-teal-300";
const button =
  "rounded-xl bg-teal-300 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-teal-200 disabled:opacity-40";
const clock = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});

type ChatMessage = {
  type: "message";
  name: string;
  text: string;
  time: string;
};

type ServerEvent =
  | { type: "joined"; name: string }
  | { type: "presence"; users: string[] }
  | ChatMessage;

type ClientEvent =
  | { type: "join"; name: string }
  | { type: "message"; text: string };

function App() {
  const [name, setName] = useState("");
  const [member, setMember] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [notice, setNotice] = useState("");
  const [users, setUsers] = useState<string[]>([]);
  const [messages, setMessages] = useState<(ChatMessage & { id: number })[]>(
    [],
  );
  const [draft, setDraft] = useState("");
  const socket = useRef<WebSocket | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const nextMessage = useRef(0);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages]);

  useEffect(() => () => socket.current?.close(), []);

  function join(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const displayName = name.trim();
    if (!displayName || socket.current) return;

    setConnecting(true);
    setNotice("");
    setMessages([]);
    setDraft("");

    const url = new URL("/ws", window.location.href);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const connection = new WebSocket(url);
    socket.current = connection;
    connection.onopen = () => {
      connection.send(
        JSON.stringify({
          type: "join",
          name: displayName,
        } satisfies ClientEvent),
      );
    };
    connection.onmessage = ({ data }: MessageEvent<string>) => {
      if (socket.current !== connection) return;
      const update = JSON.parse(data) as ServerEvent;
      switch (update.type) {
        case "joined":
          setMember(update.name);
          setConnecting(false);
          break;
        case "presence":
          setUsers(update.users);
          break;
        case "message": {
          const message = { ...update, id: nextMessage.current++ };
          setMessages((current) => [...current.slice(-199), message]);
          break;
        }
      }
    };
    connection.onclose = ({ code, reason }) => {
      if (socket.current !== connection) return;
      socket.current = null;
      setConnecting(false);
      setMember("");
      setUsers([]);
      if (code !== 1000)
        setNotice(reason || "Connection lost. Join again to continue.");
    };
  }

  function leave() {
    socket.current?.close(1000);
  }

  function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || socket.current?.readyState !== WebSocket.OPEN) return;
    socket.current.send(
      JSON.stringify({ type: "message", text } satisfies ClientEvent),
    );
    setDraft("");
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_top,_#172d42,_#020617_65%)] p-4 sm:p-8">
      {member ? (
        <section className="flex h-[min(48rem,calc(100dvh-2rem))] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-slate-700/80 bg-slate-900 shadow-2xl">
          <header className="flex items-center justify-between gap-4 border-b border-slate-800 px-5 py-4 sm:px-7">
            <div className="min-w-0">
              <h1 className="text-xl font-bold tracking-tight">Room Chat</h1>
              <p className="truncate text-sm text-slate-400">
                Chatting as {member}
              </p>
            </div>
            <button
              onClick={leave}
              className="shrink-0 rounded-lg border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800"
            >
              Leave room
            </button>
          </header>
          <div className="flex min-h-0 flex-1 flex-col md:flex-row">
            <aside className="max-h-28 shrink-0 overflow-y-auto border-b border-slate-800 bg-slate-950/30 px-5 py-4 md:max-h-none md:w-52 md:border-r md:border-b-0">
              <h2 className="text-sm font-semibold text-slate-300">
                Online{" "}
                <span className="ml-1 text-teal-300">{users.length}</span>
              </h2>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-2 md:flex-col">
                {users.map((user) => (
                  <li
                    key={user}
                    className="flex max-w-full items-center gap-2 text-sm"
                  >
                    <span
                      className="size-2 shrink-0 rounded-full bg-teal-400"
                      aria-hidden="true"
                    />
                    <span className="truncate" title={user}>
                      {user}
                    </span>
                  </li>
                ))}
              </ul>
            </aside>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <div
                ref={log}
                role="log"
                aria-label="Messages"
                className="flex-1 overflow-y-auto px-5 py-6 sm:px-7"
              >
                {messages.length === 0 && (
                  <p className="py-8 text-center text-sm text-slate-400">
                    No messages yet. Say hello!
                  </p>
                )}
                <ol className="space-y-4">
                  {messages.map((message) => (
                    <li
                      key={message.id}
                      className={`flex flex-col ${message.name === member ? "items-end" : "items-start"}`}
                    >
                      <div className="mb-1 flex max-w-full items-baseline gap-2 text-xs text-slate-400">
                        <span className="truncate font-semibold text-slate-300">
                          {message.name}
                        </span>
                        <time className="shrink-0" dateTime={message.time}>
                          {clock.format(new Date(message.time))}
                        </time>
                      </div>
                      <p
                        className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm [overflow-wrap:anywhere] ${message.name === member ? "bg-teal-300 text-slate-950" : "bg-slate-800 text-slate-100"}`}
                      >
                        {message.text}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
              <form
                onSubmit={send}
                className="flex gap-2 border-t border-slate-800 p-4 sm:gap-3 sm:px-7"
              >
                <input
                  aria-label="Message"
                  className={`${field} flex-1`}
                  placeholder="Write a message…"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={1000}
                />
                <button className={button} disabled={!draft.trim()}>
                  Send
                </button>
              </form>
            </div>
          </div>
        </section>
      ) : (
        <section className="w-full max-w-md rounded-3xl border border-slate-700/80 bg-slate-900 p-7 shadow-2xl sm:p-10">
          <h1 className="text-4xl font-bold tracking-tight">Room Chat</h1>
          <p className="mt-3 text-sm leading-6 text-slate-400">
            Choose a display name to join the conversation.
          </p>
          <form onSubmit={join} className="mt-8 grid gap-3">
            <label htmlFor="name" className="text-sm font-semibold">
              Display name
            </label>
            <input
              id="name"
              autoFocus
              autoComplete="nickname"
              className={field}
              placeholder="e.g. Alex"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={24}
              required
              disabled={connecting}
            />
            {notice && (
              <p role="alert" className="text-sm text-rose-300">
                {notice}
              </p>
            )}
            <button
              className={`${button} mt-2`}
              disabled={connecting || !name.trim()}
            >
              {connecting ? "Joining…" : "Join room"}
            </button>
          </form>
        </section>
      )}
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing root element");
createRoot(root).render(<App />);
