# Room Chat

A single shared chat room with a Go WebSocket server and a React frontend built with Vite and Tailwind CSS. Join with a display name, see who is online, and exchange messages in real time.

## Run locally

Use Go 1.27.5 or newer and Node.js 22.12 or newer.

Start Go from one terminal:

```sh
cd backend
go run -buildvcs=false .
```

Start Vite from another terminal:

```sh
cd frontend
npm ci
npm run dev
```

Open [Room Chat](http://localhost:5173) in two tabs and join with different names. Vite proxies the browser's `/ws` connection to Go at `127.0.0.1:8080`. To try it from another device on your local network, run `npm run dev -- --host` and open the network URL Vite prints.

Names are unique among connected users, ignoring case. A name becomes available again when its user leaves. Messages are delivered to connected users, and each tab keeps up to 200 messages for its current session. The demo uses display names alone for identity and has no stored chat history.

Run `npm run build` from `frontend` to build the frontend. With Go running, use `npm run preview` to try that build locally.

Tailwind setup follows the [Tailwind CSS Vite guide](https://tailwindcss.com/docs/installation/using-vite).
