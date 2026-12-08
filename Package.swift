// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "Trike",
    platforms: [.macOS(.v14)],
    targets: [
        .executableTarget(
            name: "Trike",
            // The web build is copied into the .app by scripts/bundle.sh, not by SwiftPM.
            exclude: ["Resources"]
        )
    ]
)
