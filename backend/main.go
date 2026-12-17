package main

import (
	"context"
	"log"
	"net/http"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
)

type event struct {
	Type  string   `json:"type"`
	Name  string   `json:"name,omitempty"`
	Text  string   `json:"text,omitempty"`
	Users []string `json:"users,omitempty"`
	Time  string   `json:"time,omitempty"`
}

type client struct {
	name   string
	out    chan event
	cancel context.CancelFunc
}

type room struct {
	mu      sync.Mutex
	clients map[string]*client
}

// The room lock orders joins, departures, and messages for every recipient.
func (r *room) broadcast(e event) {
	for _, member := range r.clients {
		select {
		case member.out <- e:
		default:
			member.cancel()
		}
	}
}

func (r *room) presence() {
	users := make([]string, 0, len(r.clients))
	for _, member := range r.clients {
		users = append(users, member.name)
	}
	sort.Strings(users)
	r.broadcast(event{Type: "presence", Users: users})
}

func (r *room) join(key string, c *client) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, exists := r.clients[key]; exists {
		return false
	}
	r.clients[key] = c
	c.out <- event{Type: "joined", Name: c.name}
	r.presence()
	return true
}

func (r *room) leave(key string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	delete(r.clients, key)
	r.presence()
}

func (r *room) serveWS(w http.ResponseWriter, req *http.Request) {
	conn, err := websocket.Accept(w, req, nil)
	if err != nil {
		return
	}
	defer conn.CloseNow()
	conn.SetReadLimit(16 * 1024)

	ctx, cancel := context.WithCancel(req.Context())
	defer cancel()
	joinCtx, finishJoin := context.WithTimeout(ctx, 10*time.Second)
	var input event
	err = wsjson.Read(joinCtx, conn, &input)
	finishJoin()
	if err != nil {
		return
	}

	name := strings.TrimSpace(input.Name)
	if input.Type != "join" || name == "" || utf8.RuneCountInString(name) > 24 {
		conn.Close(websocket.StatusPolicyViolation, "Enter a name between 1 and 24 characters.")
		return
	}

	key := strings.ToLower(name)
	c := &client{name: name, out: make(chan event, 32), cancel: cancel}
	if !r.join(key, c) {
		conn.Close(websocket.StatusPolicyViolation, "That name is already in use.")
		return
	}
	defer r.leave(key)

	writerDone := make(chan struct{})
	go func() {
		defer close(writerDone)
		defer cancel()
		for {
			select {
			case <-ctx.Done():
				return
			case update := <-c.out:
				writeCtx, finishWrite := context.WithTimeout(ctx, 5*time.Second)
				err := wsjson.Write(writeCtx, conn, update)
				finishWrite()
				if err != nil {
					return
				}
			}
		}
	}()
	defer func() {
		cancel()
		<-writerDone
	}()

	for {
		var input event
		if err := wsjson.Read(ctx, conn, &input); err != nil {
			return
		}
		message := strings.TrimSpace(input.Text)
		if input.Type != "message" || message == "" || utf8.RuneCountInString(message) > 1000 {
			continue
		}
		r.mu.Lock()
		r.broadcast(event{Type: "message", Name: c.name, Text: message, Time: time.Now().UTC().Format(time.RFC3339)})
		r.mu.Unlock()
	}
}

func main() {
	chat := &room{clients: make(map[string]*client)}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /ws", chat.serveWS)
	server := &http.Server{
		Addr:              "127.0.0.1:8080",
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
	}
	log.Printf("Chat WebSocket listening on %s/ws", server.Addr)
	log.Fatal(server.ListenAndServe())
}
