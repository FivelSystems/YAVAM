# YAVAM (Yet Another VaM Addon Manager) ~ ✨

> **Your .var library, but faster, smarter, and available everywhere.** 💖  
> *Manage your collection from your PC, or stay cozy in bed and use your phone.* 🛌💤

![Dashboard](docs/images/dashboard_hero.png)

Hi! This is **YAVAM**. It's a standalone tool designed to be the "Brain" for your massive Virt-A-Mate content collection. 🧠

It indexes everything (and I mean *everything*, thousands of files in seconds), figures out what's inside them, and gives you a beautiful grid to browse. Best of all? It runs a local server so you can access it from any device on your Wi-Fi.

It doesn't touch your game files, it doesn't make a mess, and it just works. Even with NAS drives! 📂✨

---

## 💖 Why you'll love it

### **Remote Access (The Best Part!)** 📱
Why sit at your desk to organize files?
- **Control from Anywhere**: Enable the web server in settings, and boom! Your entire library is on your phone/tablet.
- **Lazy Mode**: Toggling a package on your phone instantly updates it on your PC. It’s magic.
- **Wireless Drop**: Drag & drop `.var` files into your browser on your desktop to wirelessly upload them to your main library. No cables, no hassle.

### **It's actually smart** 🧠
- **No more guessing**: YAVAM looks *inside* the zip files to tell you if a package is a "Look", "Scene", "Clothing", or "Script" automatically.
- **Dependencies? Solved**: Instantly spot packages that are missing files so you can fix them.
- **Dupes be gone**: It finds duplicate packages (same file, different versions) and lets you resolve them with one click.
- **Bad File Protection**: Automatically flags corrupt `.var` files (broken zips) so you know exactly which packages need re-downloading. 🚨

### **Respects your space** 🧹
- **Non-Destructive**: It reads your files exactly where they are. No moving, no copying, no weird `_data` folders cluttering your drive.
- **Game Independent**: You don't even need Virt-A-Mate installed! It works perfectly as a pure `.var` browser for backups or external drives.
- **Clean & Fast**: It’s built to fly through hundreds of packages without stuttering.

---

## 🛠️ How to use it

### **Installation**
1.  Grab the latest `YAVAM.exe` from [Releases](https://github.com/fivelsystems/yavam/releases).
2.  Run it! (It's portable).
3.  **First Launch**: Just point it to any folder where you keep your `.var` files.
4.  **Go Remote**: Head to `Settings` -> `Phone access`, turn on "Let other devices connect", and visit the address shown on your phone!

### **Web Client**
Once you turn on the server, just type your PC's IP into any browser:
`http://<YOUR-PC-IP>:8080` (e.g., `http://192.168.1.15:8080`)

---

## 📸 See it in action

| **Your Library** | **On your Phone** |
|:---:|:---:|
| ![Grid](docs/images/grid_view.png) | ![Mobile](docs/images/mobile_view.png) |
| *Browsing is super snappy.* | *Full control, tiny package.* |

---

## 🔮 Roadmap (The fun stuff coming soon!)
- **v1.3.19**: **Latest release** 🚀 (Factory Reset, Crash Recovery, Privacy Refinements, Keybinds, Scan Optimization).
- **v1.4.0**: **In development (Unstable)** 🚧 (Local database foundation + **Stable/Unstable update channels**).
- **v1.5.0**: **Granular Control** (Hide specific "private" libraries from the web view 🤫) & **Bulk Downloads** (Grab tons of files as one big ZIP).
- **v1.8.0**: **Hub Integration** (Find missing dependencies online automatically!).

### 🧪 Stable vs Unstable
Prefer a rock-solid experience, or want to peek at new features early? Head to
`Settings → Updates and about` and pick your channel. **Stable** gets tested
releases; **Unstable** delivers weekly in-development builds. You can switch back
anytime — your data is always kept.

---

## 👩‍💻 For the Devs

This is built with **Wails** (Go + React + TypeScript). We keep the codebase clean and modular!

### Prerequisites
- **Go**: v1.26 or higher
- **Node.js**: v22.12 or higher
- **Wails CLI**: `go install github.com/wailsapp/wails/v2/cmd/wails@v2.17.7`

### If you want to use my setup:
1. Install [Scoop](https://scoop.sh/)
2. Download go and nodejs-lts through scoop
3. Install [wails](https://wails.io/) with Go
4. Clone the repository and you're ready to go!
```powershell
irm -useb get.scoop.sh | iex
scoop install git go nodejs-lts
go install github.com/wailsapp/wails/v2/cmd/wails@v2.17.7
```

### Build It
Clone the repo and run:

```bash
# Power up Dev Mode (Hot Reload)
wails dev

# Compile for Release
wails build
```

You'll find your fresh `YAVAM.exe` in the `build/bin/` folder. Happy coding! 💜

### Contributing
Want to help out? See **[CONTRIBUTING.md](.github/CONTRIBUTING.md)** for our
branching model, commit conventions, and release process.

---

*Made with love by [FivelSystems](https://github.com/fivelsystems)*
