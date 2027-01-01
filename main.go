package main

import (
	"embed"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"slices"
	"time"
	"yavam/pkg/manager"
	"yavam/pkg/services/config"
	"yavam/pkg/utils"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
)

//go:embed all:frontend/dist
var assets embed.FS

const maxLogBytes = 10 << 20

func setupLogging() (*os.File, error) {
	logPath := filepath.Join(utils.DataDir(), "application.log")
	os.MkdirAll(filepath.Dir(logPath), 0755)
	if info, err := os.Stat(logPath); err == nil && info.Size() > maxLogBytes {
		os.Rename(logPath, logPath+".old")
	}

	f, err := os.OpenFile(logPath, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0644)
	if err != nil {
		fmt.Printf("[ERROR] Failed to create log file: %v\n", err)
		return nil, err
	}

	// Redirect standard log
	log.SetOutput(f)

	// Write header
	log.Printf("=== YAVAM Session Started: %s ===\n", time.Now().Format(time.RFC3339))
	return f, nil
}

// previousProcessExitWait lets a restarting YAVAM release its single-instance lock.
const previousProcessExitWait = 4 * time.Second

func main() {
	if slices.Contains(os.Args, "--yavam-wait-for-exit") {
		time.Sleep(previousProcessExitWait)
	}
	isFactoryReset := slices.Contains(os.Args, "--factory-reset")
	var eraseErr error
	if isFactoryReset {
		eraseErr = utils.EraseDataDir()
	}

	f, _ := setupLogging()
	if f != nil {
		defer f.Close()
	}
	log.Printf("[Main] Process started. PID: %d\n", os.Getpid())
	if isFactoryReset {
		log.Printf("[Main] Factory reset finished, error: %v\n", eraseErr)
	}

	dataPath := utils.DataDir()
	os.MkdirAll(dataPath, 0755)
	cfgService, err := config.NewFileConfigService(dataPath)
	if err != nil {
		// Log error but proceed with defaults?
		log.Println("Warning: Failed to load config:", err.Error())
	}

	// Create manager with dependencies
	// Services are initialized in NewManager if nil
	mgr := manager.NewManager(nil, nil, cfgService)

	// Create an instance of the app structure
	app := NewApp(assets, mgr)

	// Create application with options
	err = wails.Run(&options.App{
		Title:     "YAVAM",
		Width:     1024,
		Height:    768,
		Frameless: true,
		AssetServer: &assetserver.Options{
			Assets: assets,
		},
		BackgroundColour: &options.RGBA{R: 27, G: 38, B: 54, A: 1},
		OnStartup:        app.startup,
		OnBeforeClose:    app.onBeforeClose,
		Bind: []interface{}{
			app,
		},
		// Removed Custom Windows Webview Options (Using Default)
		DragAndDrop: &options.DragAndDrop{
			EnableFileDrop:     true,
			DisableWebViewDrop: false,
		},
		SingleInstanceLock: &options.SingleInstanceLock{
			UniqueId:               "a4b2c8d1-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
			OnSecondInstanceLaunch: app.onSecondInstanceLaunch,
		},
	})

	if err != nil {
		log.Println("Error:", err.Error())
	}
}
