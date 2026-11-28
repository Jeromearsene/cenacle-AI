cask "cenacle" do
  arch arm: "arm64", intel: "x64"

  version "0.10.0"
  sha256 arm:   "349efe456ed6b56e70a0f4dea8e55b247f4b0a65811e8f2ee7e27865e7a8db80",
         intel: "b0c9a5d93420c20f8538c6f30da988fce3daca6d2610f34253f2241e5137e7fb"

  url "https://github.com/Jeromearsene/cenacle-AI/releases/download/v#{version}/Cenacle-#{version}-mac-#{arch}.dmg"
  name "Cénacle"
  desc "Use several Claude, ChatGPT, Gemini and Perplexity accounts in one window"
  homepage "https://jeromearsene.github.io/cenacle-AI/"

  livecheck do
    url :url
    strategy :github_latest
  end

  depends_on macos: :ventura

  app "Cenacle.app"

  # The app is signed ad hoc (no Apple Developer ID, no notarization). Gatekeeper would block the
  # first launch of a quarantined copy, so the quarantine flag is removed after the install.
  postflight_steps do
    run "/usr/bin/xattr", args: ["-dr", "com.apple.quarantine", "{{appdir}}/Cenacle.app"]
  end

  zap trash: [
    "~/Library/Application Support/Cénacle",
    "~/Library/Caches/io.github.jeromearsene.cenacle",
    "~/Library/Caches/io.github.jeromearsene.cenacle.ShipIt",
    "~/Library/Preferences/io.github.jeromearsene.cenacle.plist",
    "~/Library/Saved Application State/io.github.jeromearsene.cenacle.savedState",
  ]

  caveats <<~EOS
    Cénacle is not signed with an Apple Developer ID, so macOS cannot update it by itself.
    Update it with Homebrew:
      brew upgrade --cask cenacle
  EOS
end
