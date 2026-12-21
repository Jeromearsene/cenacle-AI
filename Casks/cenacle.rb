cask "cenacle" do
  arch arm: "arm64", intel: "x64"

  version "0.22.1"
  sha256 arm:   "6f6dae81031c1a8862212485f21483ed8aeb145c406c1ba164f3c7d9233cdb4a",
         intel: "c7c5f88163457e72c4e9e711798a6d515ce2a342b545a4879e97b6261d55efd9"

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
