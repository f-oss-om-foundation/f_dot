//
// i2097i adapted from:
// https://raw.githubusercontent.com/gorilla/websocket/refs/heads/main/examples/echo/server.go

// Copyright 2015 The Gorilla WebSocket Authors. All rights reserved.
// Use of this source code is governed by a BSD-style
// license that can be found in the LICENSE file.

package main

import (
  "log"
  "net/http"
  "html/template"
  "os"
  "strings"
  // "time"
  "path"
  "path/filepath"
  "sync"
  "github.com/gorilla/websocket"
)

var upgrader = websocket.Upgrader{
  CheckOrigin: func(*http.Request) bool {
    return true
  },
}

var indexHtmlTemplate = template.Must(template.New("").Parse("<html></html>"))

var displayFileName = "display"
var controlsFileName = "controls"
var projectorFileName = "projector"
var projectorInputFileName = "projector_input"
var inputFileName = "input"
var connManager = newConnManager()

type ConnManager struct {
  mu      sync.RWMutex
  clients map[*websocket.Conn]bool
}

func newConnManager() *ConnManager {
  return &ConnManager{
    clients: make(map[*websocket.Conn]bool),
  }
}

func (m *ConnManager) add(conn *websocket.Conn) {
  m.mu.Lock()
  defer m.mu.Unlock()
  m.clients[conn] = true
}

func (m *ConnManager) remove(conn *websocket.Conn) {
  m.mu.Lock()
  defer m.mu.Unlock()
  delete(m.clients, conn)
}

func (m *ConnManager) broadcast(message []byte) {
  m.mu.Lock()
  defer m.mu.Unlock()

  for conn := range m.clients {
    err := conn.WriteMessage(websocket.TextMessage, message)
    if err != nil {
      log.Printf("Broadcast error, removing client: %v", err)
      conn.Close()
      delete(m.clients, conn)
    }
  }
}

func writeDisplay(displayFileData []byte) {
  connManager.broadcast(displayFileData)
}

func renderWebsockets(w http.ResponseWriter, req *http.Request) {
  log.Print("starting renderWebsockets:", req)
  c, err := upgrader.Upgrade(w, req, nil)
  if err != nil {
    log.Print("upgrade:", err)
    return
  }
  defer c.Close()

  connManager.add(c)

  path, err := os.Executable()
  if err != nil {
    log.Print("path, err := os.Executable() error!", err)
  }
  os.ReadDir(path)

  // send display file
  displayFileData, err := os.ReadFile(pathForFilename(displayFileName))
  if err != nil {
    log.Print("failed to read:", displayFileName)
  } else {
    writeDisplay(displayFileData)
  }

  // send controls file
  controlsFileData, err := os.ReadFile(pathForFilename(controlsFileName))
  if err != nil {
    log.Print("failed to read:", controlsFileName)
  } else {
    connManager.broadcast(controlsFileData)
  }

  type wsMessage struct {
    messageType int
    message     []byte
    err         error
  }
  messageChan := make(chan wsMessage)

  // Channel to signal when to stop reading
  done := make(chan bool)

  go func() {
    for {
      messageType, message, err := c.ReadMessage()
      select {
      case messageChan <- wsMessage{messageType, message, err}:
      case <-done:
        return
      }
      if err != nil {
        return
      }
    }
  }()

  defer close(done)

  for {
    select {
    case msg := <-messageChan:
      var inputFileToWrite = pathForFilename(inputFileName)
      log.Print("checking input type...")
      log.Print("is for projector input? ", strings.Contains(string(msg.message), "\"position\":{"))
      if strings.Contains(string(msg.message), "\"position\":{") {
        inputFileToWrite = pathForFilename(projectorInputFileName)
      }
      log.Print("writing input to ", inputFileToWrite)
      os.WriteFile(inputFileToWrite, []byte(msg.message), 0644)
      if err != nil {
        log.Fatal(err)
      }
    }
  }
}

func html(w http.ResponseWriter, req *http.Request) {
  log.Print("serve html:", req.URL.Path)
  indexHtmlTemplate.Execute(w, struct {}{})
}

func javascript(w http.ResponseWriter, req *http.Request) {
  log.Print("serve javascript:", req.URL.Path)
  fileName := path.Base(req.URL.Path)
  w.Header().Set("Content-Type", "application/javascript; charset=UTF-8")

  http.ServeFile(w, req, pathForFilename("javascript/"+fileName))
}

func stylesheets(w http.ResponseWriter, req *http.Request) {
  log.Print("serve stylesheets:", req.URL.Path)
  fileName := path.Base(req.URL.Path)
  w.Header().Set("Content-Type", "text/css; charset=UTF-8")

  http.ServeFile(w, req, pathForFilename("stylesheets/"+fileName))
}

func canvas(w http.ResponseWriter, req *http.Request) {
  log.Print("serve canvas:", req.URL.Path)
  parts := strings.Split(req.URL.Path, "/canvas/")
  if len(parts) > 0 {
		last := parts[len(parts)-1]
		w.Header().Set("Content-Type", "application/javascript; charset=UTF-8")
    http.ServeFile(w, req, pathForCanvasRequest(last))
	} else {
    panic("invalid canvas request!")
  }
}

func ready() {
  log.Print("got ready from f_dot")
  // send display file
  displayFileData, err := os.ReadFile(pathForFilename(displayFileName))
  if err != nil {
    log.Print("failed to read:", displayFileName)
  } else {
    writeDisplay(displayFileData)
  }

  // send controls file
  controlsFileData, err := os.ReadFile(pathForFilename(controlsFileName))
  if err != nil {
    log.Print("failed to read:", controlsFileName)
  } else {
    connManager.broadcast([]byte(controlsFileData))
  }

  // send projector file
  projectorFileData, err := os.ReadFile(pathForFilename(projectorFileName))
  if err != nil {
    log.Print("failed to read:", projectorFileName)
  } else {
    connManager.broadcast([]byte(projectorFileData))
  }
}

func pathForFilename(f string) string {
  path, err := os.Executable()
  if err != nil {
    log.Fatal(err)
  }

  return filepath.Join(filepath.Dir(path), f)
}

func pathForCanvasRequest(path string) string {
  return filepath.Join(ensureLocalThreejs(), path)
}

func ensureLocalThreejs() string {
  local_threejs, exists := os.LookupEnv("LOCAL_THREEJS")
  if !exists {
		panic("LOCAL_THREEJS is not set")
	}

  return local_threejs
}

// router
func router(wr http.ResponseWriter, req *http.Request) {
  defer req.Body.Close()

  if websocket.IsWebSocketUpgrade(req) {
    renderWebsockets(wr, req)
  } else if req.URL.Path == "/ready" {
    ready()
  } else if req.URL.Path == "/" {
    html(wr, req)
  } else if strings.Contains(req.URL.Path, "/javascript/") {
    javascript(wr, req)
  }  else if strings.Contains(req.URL.Path, "/stylesheets/") {
    stylesheets(wr, req)
  }  else if strings.Contains(req.URL.Path, "/canvas/") {
    canvas(wr, req)
  }
}

func main() {
  indexHtmlTemplate = template.Must(template.ParseFiles(pathForFilename("index.html")))
  ensureLocalThreejs()
  localhostOnly, exists := os.LookupEnv("LOCALHOST_ONLY")
  var serveUrl = "127.0.0.1:8080"
  if exists && localhostOnly != "true" {
    serveUrl = ":8080"
  }

	log.Fatal(http.ListenAndServe(serveUrl, http.HandlerFunc(router)))
}
