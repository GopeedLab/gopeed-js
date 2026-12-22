// Integration fixture. Run inside the pinned Gopeed module so the test exercises
// the same HTTP handler and extension engine as the desktop application's MCP endpoint.
package main

import (
	"fmt"
	"io"
	"log"
	"net/http/httptest"
	"os"

	"github.com/GopeedLab/gopeed/pkg/download"
	"github.com/GopeedLab/gopeed/pkg/mcpserver"
)

func main() {
	d := download.NewDownloader(&download.DownloaderConfig{Storage: download.NewMemStorage(), StorageDir: os.Args[1]})
	if err := d.Setup(); err != nil {
		log.Fatal(err)
	}
	defer d.Close()
	server := httptest.NewServer(mcpserver.NewHandler(d))
	defer server.Close()
	fmt.Println(server.URL)
	_, _ = io.Copy(io.Discard, os.Stdin)
}
