import Cocoa
import ImageIO
import UniformTypeIdentifiers

let args = CommandLine.arguments
guard args.count >= 2 else {
    fputs("Usage: swift generate-icon.swift <output.icns>\n", stderr)
    exit(1)
}
let outURL = URL(fileURLWithPath: args[1])

// Standard Apple ICNS PNG chunk types
let specs: [(Int, String)] = [
    (16, "icp4"),
    (32, "ic11"),
    (32, "icp5"),
    (64, "ic12"),
    (128, "ic07"),
    (256, "ic13"),
    (256, "ic08"),
    (512, "ic14"),
    (512, "ic09"),
    (1024, "ic10"),
]

let srgb = CGColorSpace(name: CGColorSpace.sRGB)!

func renderPngData(size: Int) -> Data {
    let s = CGFloat(size)
    guard let ctx = CGContext(
        data: nil,
        width: size,
        height: size,
        bitsPerComponent: 8,
        bytesPerRow: size * 4,
        space: srgb,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else {
        fatalError("Failed to create CGContext")
    }

    ctx.clear(CGRect(x: 0, y: 0, width: s, height: s))

    let inset = s * 0.08
    let rect = CGRect(x: inset, y: inset, width: s - 2 * inset, height: s - 2 * inset)
    let corner = s * 0.22
    let path = CGPath(roundedRect: rect, cornerWidth: corner, cornerHeight: corner, transform: nil)

    ctx.saveGState()
    ctx.addPath(path)
    ctx.clip()

    // Deep indigo -> royal blue gradient
    let c1 = CGColor(colorSpace: srgb, components: [0.13, 0.18, 0.44, 1.0])!
    let c2 = CGColor(colorSpace: srgb, components: [0.24, 0.36, 0.85, 1.0])!
    let grad = CGGradient(colorsSpace: srgb, colors: [c1, c2] as CFArray, locations: [0.0, 1.0])!
    ctx.drawLinearGradient(
        grad,
        start: CGPoint(x: rect.minX, y: rect.minY),
        end: CGPoint(x: rect.maxX, y: rect.maxY),
        options: []
    )

    // Subtle split-pane right sheen
    ctx.setFillColor(CGColor(colorSpace: srgb, components: [1, 1, 1, 0.10])!)
    ctx.fill(CGRect(x: s * 0.50, y: inset, width: s * 0.42, height: s - 2 * inset))

    // Center divider
    ctx.setFillColor(CGColor(colorSpace: srgb, components: [1, 1, 1, 0.25])!)
    ctx.fill(CGRect(x: s * 0.495, y: inset + s * 0.10, width: max(1, s * 0.012), height: s - 2 * inset - s * 0.20))

    // Left pane: luminous Lean turnstile symbol (⊢)
    ctx.setFillColor(CGColor(colorSpace: srgb, components: [1, 1, 1, 1.0])!)
    let stroke = max(1.5, s * 0.055)
    let leftX = s * 0.25
    let stemBottom = s * 0.30
    let stemHeight = s * 0.40
    ctx.fill(CGRect(x: leftX, y: stemBottom, width: stroke, height: stemHeight))
    ctx.fill(CGRect(x: leftX, y: s * 0.50 - stroke / 2, width: s * 0.17, height: stroke))

    // Right pane: clean mathematical prose lines
    let lineX = s * 0.565
    let lineH = max(1.2, s * 0.038)
    let lineRadius = lineH / 2
    let widths: [CGFloat] = [0.24, 0.20, 0.26, 0.17]
    let ys: [CGFloat] = [0.63, 0.535, 0.44, 0.345]
    for idx in 0..<widths.count {
        let r = CGRect(x: lineX, y: s * ys[idx], width: s * widths[idx], height: lineH)
        let lp = CGPath(roundedRect: r, cornerWidth: lineRadius, cornerHeight: lineRadius, transform: nil)
        let alpha: CGFloat = idx == 0 ? 0.96 : 0.78
        ctx.setFillColor(CGColor(colorSpace: srgb, components: [1, 1, 1, alpha])!)
        ctx.addPath(lp)
        ctx.fillPath()
    }

    ctx.restoreGState()

    // Crisp outer rim highlight
    ctx.addPath(path)
    ctx.setStrokeColor(CGColor(colorSpace: srgb, components: [1, 1, 1, 0.24])!)
    ctx.setLineWidth(max(1.0, s * 0.014))
    ctx.strokePath()

    let data = NSMutableData()
    guard let image = ctx.makeImage(),
          let dest = CGImageDestinationCreateWithData(data, UTType.png.identifier as CFString, 1, nil) else {
        fatalError("Failed to create PNG data destination")
    }
    CGImageDestinationAddImage(dest, image, nil)
    guard CGImageDestinationFinalize(dest) else {
        fatalError("Failed to finalize PNG data")
    }
    return data as Data
}

func appendUInt32BE(_ value: UInt32, to data: inout Data) {
    var be = value.bigEndian
    withUnsafeBytes(of: &be) { data.append(contentsOf: $0) }
}

var body = Data()
for (size, ostype) in specs {
    let png = renderPngData(size: size)
    body.append(contentsOf: ostype.utf8)
    appendUInt32BE(UInt32(8 + png.count), to: &body)
    body.append(png)
}

var icns = Data()
icns.append(contentsOf: "icns".utf8)
appendUInt32BE(UInt32(8 + body.count), to: &icns)
icns.append(body)

try FileManager.default.createDirectory(at: outURL.deletingLastPathComponent(), withIntermediateDirectories: true)
try icns.write(to: outURL)
