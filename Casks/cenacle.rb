cask "cenacle" do
  arch arm: "arm64", intel: "x64"

  version "0.9.0"
  sha256 arm:   "556ae14116ba7d8a218126c882a403974a187865c068525682aae7b37d69784a",
         intel: "86ea65c1aa7fca6d5cabd659b2377022e59e0297858e5ba03042d46a69d05e9c"

  url "https://github.com/Jeromearsene/cenacle-AI/releases/download/v#{version}/Cenacle-#{version}-mac-#{arch}.dmg",
      verified: "github.com/Jeromearsene/cenacle-AI/"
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
