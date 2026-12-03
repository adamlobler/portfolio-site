// Lifts the subject out of the About portrait, leaving a transparent background.
//
// Run by hand (`yarn img:cutout`), never from `prebuild` or `verify`: this needs
// swift and Apple's Vision framework, neither of which exists in CI, and its
// output is a committed asset. The companion Node step
// (`scripts/cutout-portrait.mjs`) trims and re-encodes what this writes.
//
// usage: swift scripts/cutout-portrait.swift <input image> <output png>

import CoreImage
import Foundation
import ImageIO
import Vision
import UniformTypeIdentifiers

func die(_ message: String) -> Never {
  FileHandle.standardError.write(Data("cutout-portrait: \(message)\n".utf8))
  exit(1)
}

let args = Array(CommandLine.arguments.dropFirst())
guard args.count == 2 else { die("usage: cutout-portrait.swift <input> <output.png>") }
let inputURL = URL(fileURLWithPath: args[0])
let outputURL = URL(fileURLWithPath: args[1])

// ImageIO decodes WebP read-only on macOS, so the source needs no conversion.
guard let source = CGImageSourceCreateWithURL(inputURL as CFURL, nil),
      let cgImage = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
  die("could not decode \(inputURL.path)")
}

let request = VNGenerateForegroundInstanceMaskRequest()
let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
do {
  try handler.perform([request])
} catch {
  die("Vision failed: \(error.localizedDescription)")
}

guard let result = request.results?.first, !result.allInstances.isEmpty else {
  die("no foreground subject found in \(inputURL.lastPathComponent)")
}

// `allInstances` rather than a hand-picked index: a portrait is one subject, and
// asking for every instance keeps a detached arm or hair wisp attached.
let masked: CVPixelBuffer
do {
  masked = try result.generateMaskedImage(
    ofInstances: result.allInstances,
    from: handler,
    croppedToInstancesExtent: false
  )
} catch {
  die("masking failed: \(error.localizedDescription)")
}

let ciImage = CIImage(cvPixelBuffer: masked)
let context = CIContext()
guard let colorSpace = CGColorSpace(name: CGColorSpace.sRGB) else { die("no sRGB color space") }
guard let out = context.createCGImage(ciImage, from: ciImage.extent, format: .RGBA8, colorSpace: colorSpace) else {
  die("could not rasterise the masked image")
}

guard let destination = CGImageDestinationCreateWithURL(
  outputURL as CFURL, UTType.png.identifier as CFString, 1, nil
) else {
  die("could not create \(outputURL.path)")
}
CGImageDestinationAddImage(destination, out, nil)
guard CGImageDestinationFinalize(destination) else { die("could not write \(outputURL.path)") }

print("✓ cutout: \(out.width)×\(out.height) → \(outputURL.path)")
