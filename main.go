package main

import (
	"embed"
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"os"

	"shopapp/internal/server"
)

//go:embed web/static/*
var staticFiles embed.FS

func main() {
	srv := server.New()
	mux := http.NewServeMux()
	srv.RegisterRoutes(mux)

	staticFS, err := fs.Sub(staticFiles, "web/static")
	if err != nil {
		log.Fatal(err)
	}

	mux.Handle("GET /static/", http.StripPrefix("/static/", http.FileServer(http.FS(staticFS))))
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFileFS(w, r, staticFS, "index.html")
	})

	port := os.Getenv("PORT")
	if port == "" {
		port = "8081"
	}
	addr := ":" + port
	fmt.Printf("LuxeMart running at http://localhost%s\n", addr)
	fmt.Printf("Open on your phone (same Wi-Fi): http://<your-ip>%s\n", addr)
	log.Fatal(http.ListenAndServe(addr, mux))
}
