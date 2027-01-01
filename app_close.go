package main

import (
	"context"
	"log"
	stdruntime "runtime"
	"strings"

	"github.com/energye/systray"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

const closeRequestedEvent = "app:close-requested"

func (a *App) onBeforeClose(ctx context.Context) (prevent bool) {
	log.Printf("[App] onBeforeClose called. isQuitting=%v, pendingFactoryReset=%v", a.isQuitting, a.pendingFactoryReset)
	if a.pendingFactoryReset || a.isQuitting {
		a.Shutdown()
		return false
	}
	if a.minimizeOnClose {
		a.HideToTray()
		return true
	}
	if question := a.questionBeforeClosing(); question != "" {
		if a.canAskBeforeClosing.Load() {
			runtime.EventsEmit(ctx, closeRequestedEvent)
			return true
		}
		if !a.confirmQuitNatively(question) {
			return true
		}
	}
	a.Shutdown()
	return false
}

// questionBeforeClosing names what closing YAVAM would cut off, or is empty.
func (a *App) questionBeforeClosing() string {
	var reasons []string
	if a.manager != nil && a.manager.Jobs != nil && len(a.manager.Jobs.Unfinished()) > 0 {
		reasons = append(reasons, "Work on your packages is not finished. Closing YAVAM stops it, and what is done stays done.")
	}
	if a.server != nil && a.server.IsRunning() {
		reasons = append(reasons, "The web server is running. Closing YAVAM stops it and cuts off connected devices.")
	}
	if len(reasons) == 0 {
		return ""
	}
	return strings.Join(reasons, "\n\n") + "\n\nClose YAVAM?"
}

// SetCanAskBeforeClosing tells whether the window can show its own question before
// closing. Without it, for example after a crash of the interface, Windows asks,
// so YAVAM can always be closed.
func (a *App) SetCanAskBeforeClosing(canAsk bool) {
	a.canAskBeforeClosing.Store(canAsk)
}

// QuitApp closes YAVAM without asking again.
func (a *App) QuitApp() {
	a.isQuitting = true
	runtime.Quit(a.ctx)
}

// HideToTray hides the window and keeps YAVAM, with its web server, running.
func (a *App) HideToTray() {
	runtime.EventsEmit(a.ctx, "window:suspend")
	runtime.WindowHide(a.ctx)
	if a.trayRunning {
		return
	}
	a.trayRunning = true
	go func() {
		stdruntime.LockOSThread() // the tray's message loop belongs to one thread
		systray.Run(a.onTrayReady, a.onTrayExit)
	}()
}

func (a *App) confirmQuitNatively(question string) bool {
	answer, err := runtime.MessageDialog(a.ctx, runtime.MessageDialogOptions{
		Type:          runtime.QuestionDialog,
		Title:         "Close YAVAM?",
		Message:       question,
		Buttons:       []string{"Yes", "No"},
		DefaultButton: "No",
		CancelButton:  "No",
	})
	return err != nil || answer != "No"
}
