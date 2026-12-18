import AVFoundation
import MapKit
import SwiftUI
import UniformTypeIdentifiers
import VisionKit

enum Capture: String, Identifiable {
  case qr, photo, video
  var id: String { rawValue }
}
struct Scanner: UIViewControllerRepresentable {
  let result: (String) -> Void
  class Delegate: NSObject, DataScannerViewControllerDelegate {
    let result: (String) -> Void
    init(_ result: @escaping (String) -> Void) { self.result = result }
    func dataScanner(
      _ scanner: DataScannerViewController, didAdd addedItems: [RecognizedItem],
      allItems: [RecognizedItem]
    ) {
      for item in addedItems {
        if case .barcode(let code) = item, let value = code.payloadStringValue {
          scanner.stopScanning()
          result(value)
          return
        }
      }
    }
  }
  func makeCoordinator() -> Delegate { Delegate(result) }
  func makeUIViewController(context: Context) -> DataScannerViewController {
    let controller = DataScannerViewController(
      recognizedDataTypes: [.barcode()], isHighlightingEnabled: true)
    controller.delegate = context.coordinator
    DispatchQueue.main.async { try? controller.startScanning() }
    return controller
  }
  func updateUIViewController(_ controller: DataScannerViewController, context: Context) {}
}
struct Camera: UIViewControllerRepresentable {
  let movie: Bool
  let result: (Data?, String) -> Void
  class Delegate: NSObject, UINavigationControllerDelegate, UIImagePickerControllerDelegate {
    let parent: Camera
    init(_ parent: Camera) { self.parent = parent }
    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
      parent.result(nil, "")
    }
    func imagePickerController(
      _ picker: UIImagePickerController,
      didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
    ) {
      if let url = info[.mediaURL] as? URL {
        let bytes = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? Int.max
        parent.result(bytes <= 12_582_912 ? try? Data(contentsOf: url) : nil, "video/quicktime")
      } else {
        let image = info[.originalImage] as? UIImage
        parent.result(image?.jpegData(compressionQuality: 0.75), "image/jpeg")
      }
    }
  }
  func makeCoordinator() -> Delegate { Delegate(self) }
  func makeUIViewController(context: Context) -> UIImagePickerController {
    let camera = UIImagePickerController()
    camera.sourceType = .camera
    camera.mediaTypes = [movie ? UTType.movie.identifier : UTType.image.identifier]
    camera.videoMaximumDuration = 15
    camera.videoQuality = .typeMedium
    camera.delegate = context.coordinator
    return camera
  }
  func updateUIViewController(_ controller: UIImagePickerController, context: Context) {}
}
struct Ink: View {
  let lines: [[CGPoint]]
  var body: some View {
    Canvas { ctx, size in
      for line in lines where line.count > 1 {
        var p = Path()
        p.addLines(line.map { CGPoint(x: $0.x * size.width, y: $0.y * size.height) })
        ctx.stroke(p, with: .color(.black), lineWidth: 2)
      }
    }.background(.white)
  }
}
struct Visit: View {
  @EnvironmentObject var field: Field
  @Environment(\.openURL) var openURL
  let job: Job
  @State private var note = ""
  @State private var tab = "Visit"
  @State private var rate = "Regular"
  @State private var item = ""
  @State private var qty = "1"
  @State private var cost = ""
  @State private var supplier = ""
  @State private var source = "Taken from Truck"
  @State private var work = ""
  @State private var signer = ""
  @State private var strokes = [[CGPoint]]()
  @State private var current = [CGPoint]()
  @State private var capture: Capture?
  @State private var confirm = false
  var phase: String { job.phase ?? "ready" }
  var available: Bool { job.role != nil && job.hold != true }
  @discardableResult func enqueue(_ kind: String, _ title: String, _ body: [String: String] = [:])
    -> Bool
  {
    field.add(title, job: job.id, action: body.merging(["kind": kind]) { _, new in new })
  }
  func camera(_ type: Capture) {
    Task {
      guard await AVCaptureDevice.requestAccess(for: .video) else {
        field.message = "Enable Camera in Settings"
        return
      }
      if type == .qr {
        guard DataScannerViewController.isSupported, DataScannerViewController.isAvailable else {
          field.message = "Enter the printed code on this device"
          return
        }
      } else if !UIImagePickerController.isSourceTypeAvailable(.camera) {
        field.message = "Camera unavailable"
        return
      }
      capture = type
    }
  }
  var body: some View {
    Form {
      Section {
        Text(job.site).font(.headline)
        Text(job.address)
        Button("Directions", systemImage: "arrow.triangle.turn.up.right.diamond") {
          var url = URLComponents(string: "https://maps.apple.com/")!
          url.queryItems = [URLQueryItem(name: "daddr", value: job.address)]
          if let target = url.url { openURL(target) }
        }
        if job.hold == true { Text("On hold · Check with dispatch") }
        if job.role == nil { Text("Sync before your first visit") }
        Text(field.message).foregroundStyle(.secondary)
      }
      Picker("Section", selection: $tab) {
        ForEach(["Visit", "Parts", "History", "Finish"], id: \.self) { Text($0) }
      }.pickerStyle(.segmented)
      switch tab {
      case "Visit": activity
      case "Parts": parts
      case "History":
        Section("Equipment & past visits") {
          Text((job.equipment ?? "").isEmpty ? "No linked equipment" : job.equipment!)
        }
      default: finish
      }
    }.navigationTitle("WO #\(job.id)").navigationBarTitleDisplayMode(.inline)
      .sheet(item: $capture) { mode in
        if mode == .qr {
          NavigationStack {
            Scanner { value in
              item = String(value.prefix(200))
              capture = nil
            }.navigationTitle("Scan part").toolbar { Button("Cancel") { capture = nil } }
          }
        } else {
          Camera(movie: mode == .video) { bytes, mime in
            capture = nil
            if mime.isEmpty { return }
            guard let bytes, bytes.count <= 12_582_912 else {
              field.message = "Use a shorter clip or photo up to 12 MB"
              return
            }
            enqueue(
              "media", mode == .video ? "Video" : "Photo",
              ["data": bytes.base64EncodedString(), "mime": mime])
          }
        }
      }
  }
  @ViewBuilder var activity: some View {
    Section("Assignment") {
      Text(job.task)
      if !job.instruction.isEmpty { Text(job.instruction) }
    }
    Section(phase.capitalized) {
      switch phase {
      case "ready": Button("Start travel", systemImage: "car") { enqueue("travel", "Travel") }
      case "travel": Button("Arrived", systemImage: "mappin") { enqueue("arrive", "Arrived") }
      case "working":
        Text(Date(timeIntervalSince1970: (Double(job.since ?? "") ?? 0) / 1000), style: .timer)
          .font(.title.monospacedDigit())
        Picker("Time category", selection: $rate) {
          ForEach(["Regular", "OT 1.5", "OT 2.0"], id: \.self) { Text($0) }
        }.pickerStyle(.segmented)
        Button("Stop timer", systemImage: "stop.circle") {
          enqueue("stop", "Log " + rate, ["rate": rate])
        }
      default:
        if job.invoiceOnly != true {
          Button("Start work", systemImage: "play.circle") { enqueue("start", "Start work") }
        }
      }
    }.disabled(!available)
    Section("Evidence") {
      Button("Take photo", systemImage: "camera") { camera(.photo) }
      Button("Record short video", systemImage: "video") { camera(.video) }
    }.disabled(!available)
    Section("Note for the office") {
      TextField("Follow-up needed", text: $note, axis: .vertical)
      Button("Save note") { if field.add(note, job: job.id) { note = "" } }.disabled(
        !available || note.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
          || note.utf16.count > 2000)
    }
  }
  var parts: some View {
    Section("Material or purchase") {
      Picker("Source", selection: $source) {
        ForEach(["Taken from Truck", "Tech Received", "Office to Order"], id: \.self) { Text($0) }
      }
      Button("Scan QR or barcode", systemImage: "barcode.viewfinder") { camera(.qr) }
      TextField("Part or scanned code", text: $item)
      TextField("Quantity", text: $qty).keyboardType(.decimalPad)
      TextField("Unit cost CAD, optional", text: $cost).keyboardType(.decimalPad)
      TextField("Supplier", text: $supplier)
      Button(source == "Office to Order" ? "Request purchase" : "Add material") {
        if enqueue(
          "part", source + " · " + item,
          ["source": source, "qty": qty, "cost": cost, "vendor": supplier, "text": item])
        {
          item = ""
          qty = "1"
          cost = ""
        }
      }.disabled(!valid)
    }.disabled(!available || phase == "ready" || job.invoiceOnly == true)
  }
  var valid: Bool {
    !item.trimmingCharacters(in: .whitespaces).isEmpty && item.utf16.count <= 200
      && supplier.utf16.count <= 150 && (Double(qty) ?? 0) > 0
      && (cost.isEmpty || (Double(cost) ?? -1) >= 0)
  }
  @ViewBuilder var finish: some View {
    if phase != "arrived" { Text("Arrive and stop the work timer before completing.") }
    Section("Work performed") {
      TextField("Summarize the work", text: $work, axis: .vertical).lineLimit(3...10)
    }
    if job.signed == true {
      Text("Signature on file")
    } else {
      Section("Customer signature") {
        TextField("Customer name", text: $signer)
        Text("I acknowledge the work described above.").font(.footnote)
        GeometryReader { geo in
          Ink(lines: strokes + [current]).contentShape(Rectangle()).gesture(
            DragGesture(minimumDistance: 0).onChanged { v in
              current.append(
                CGPoint(x: v.location.x / geo.size.width, y: v.location.y / geo.size.height))
            }.onEnded { _ in
              strokes.append(current)
              current = []
            })
        }.frame(height: 160).border(.secondary).accessibilityLabel("Signature area")
        Button("Clear signature") { strokes = [] }
      }
    }
    Button("Complete visit") { confirm = true }.disabled(!canFinish)
      .confirmationDialog(
        "Send this completed visit to the office?", isPresented: $confirm, titleVisibility: .visible
      ) {
        Button("Complete visit") {
          var a = ["text": work]
          if job.signed != true {
            let renderer = ImageRenderer(
              content: Ink(lines: strokes).frame(width: 600, height: 250))
            guard let png = renderer.uiImage?.pngData(), png.count < 89000 else {
              field.message = "Please redraw the signature"
              return
            }
            a["signer"] = signer
            a["image"] = png.base64EncodedString()
          }
          enqueue("complete", "Complete visit", a)
        }
      }
  }
  var canFinish: Bool {
    available && phase == "arrived" && !work.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
      && work.utf16.count <= 4000
      && (job.signed == true
        || (!signer.trimmingCharacters(in: .whitespaces).isEmpty && signer.utf16.count <= 100
          && strokes.contains { $0.count > 3 }))
  }
}
