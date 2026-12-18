import BackgroundTasks
import LocalAuthentication
import Network
import SwiftUI
import UserNotifications

struct Login: Decodable { let token, ticket: String? }
struct Feed: Decodable {
  let scope: String
  let jobs: [Job]
}
@MainActor final class Field: ObservableObject {
  @Published var data = Snapshot()
  @Published var token = Storage.token()
  @Published var ticket: String?
  @Published var message = ""
  @Published var busy = false
  @Published var unlocked = !UserDefaults.standard.bool(forKey: "lock")
  func unlock(enable: Bool = false) async {
    do {
      if try await LAContext().evaluatePolicy(
        .deviceOwnerAuthentication, localizedReason: "Access your saved assignments")
      {
        if enable { UserDefaults.standard.set(true, forKey: "lock") }
        unlocked = true
      }
    } catch { message = "Unlock cancelled or device passcode not configured" }
  }
  func alerts() async {
    do {
      guard
        try await UNUserNotificationCenter.current().requestAuthorization(options: [
          .alert, .badge, .sound,
        ])
      else {
        message = "Enable notifications in Settings"
        return
      }
      UIApplication.shared.registerForRemoteNotifications()
    } catch { message = "Notifications unavailable" }
  }
  func device(_ value: String) async {
    guard let token else { return }
    do {
      _ = try await request("me/field-device", token, ["platform": "apple", "token": value])
      UserDefaults.standard.set(value, forKey: "apns")
      message = "Assignment alerts enabled"
    } catch { message = "Push registration unavailable" }
  }
  var jobs: [Job] {
    var jobs = data.jobs
    for n in data.notes {
      if let a = n.action, let i = jobs.firstIndex(where: { $0.id == n.job && $0.role == a["role"] }) { jobs[i].apply(a) }
    }
    return jobs.filter { $0.phase != "done" }
  }
  private let monitor = NWPathMonitor()
  private let automatic: Bool
  private let origin: String
  init(testPort: Int? = nil) {
    automatic = testPort == nil
    origin = "https://plenum-api-045a77e0c8f2.herokuapp.com/api/"
    #if DEBUG
    if let testPort {
      originOverride = "http://127.0.0.1:\(testPort)/api/"
    } else if NSClassFromString("XCTestCase") != nil { locked = true; return }
    #endif
    do { data = try Storage.read() } catch {
      message = "Cannot read this device. Restart before signing in."
      locked = true
    }
    guard automatic else { return }
    monitor.pathUpdateHandler = { [weak self] path in
      if path.status == .satisfied { Task { @MainActor in await self?.sync() } }
    }
    monitor.start(queue: DispatchQueue(label: "reachability"))
  }
  private var originOverride: String?
  private var locked = false
  func request(_ path: String, _ auth: String?, _ body: [String: String]? = nil) async throws
    -> Data
  {
    var req = URLRequest(
      url: URL(string: (originOverride ?? origin) + path)!,
      timeoutInterval: 18)
    if let body {
      req.httpMethod = "POST"
      req.httpBody = try JSONEncoder().encode(body)
      req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    }
    if let auth { req.setValue("Bearer " + auth, forHTTPHeaderField: "Authorization") }
    let (bytes, response) = try await URLSession.shared.data(for: req)
    let status = (response as? HTTPURLResponse)?.statusCode
    if status == 401 { throw Problem.session }
    guard status == 200 else { throw Problem.network }
    return bytes
  }
  func commit(_ copy: Snapshot) throws {
    try Storage.save(copy)
    data = copy
  }
  @discardableResult func add(_ text: String, job: Int, action: [String: String]? = nil) -> Bool {
    guard token != nil else { return false }
    var row = Note(job: job, text: text)
    if var a = action {
      guard let role = jobs.first(where: { $0.id == job })?.role else {
        message = "Refresh assignments first"
        return false
      }
      a["role"] = role
      a["key"] = row.id
      a["at"] = a["at"] ?? String(Int64(Date().timeIntervalSince1970 * 1000))
      row.action = a
    }
    var copy = data
    copy.notes.append(row)
    do {
      if let encoded = copy.notes[copy.notes.count-1].action?.removeValue(forKey:"data") {
        guard let bytes = Data(base64Encoded:encoded), bytes.count <= 12582912 else { throw Problem.disk }
        try bytes.write(to: Storage.media(row.id), options:[.atomic, .completeFileProtectionUntilFirstUserAuthentication])
      }
      try commit(copy)
      message = "Saved on device"
      if automatic { schedule(); Task { await sync() } }
      return true
    } catch {
      try? FileManager.default.removeItem(at: Storage.media(row.id))
      message = "Could not save. Check device storage."
      return false
    }
  }
  func discard(_ id: String) {
    do {
      var next = data
      next.notes.removeAll { $0.id == id }
      try commit(next)
      try? FileManager.default.removeItem(at: Storage.media(id))
    } catch { message = "Device storage error" }
  }
  func signOut() {
    guard !busy, data.notes.isEmpty else { return }
    do {
      if let token, let id = UserDefaults.standard.string(forKey: "apns") {
        Task { _ = try? await request("me/field-device", token, ["platform":"apple","token":id,"remove":"true"]) }
        UserDefaults.standard.removeObject(forKey: "apns")
      }
      try Storage.store(nil)
      token = nil
      ticket = nil
      try commit(Snapshot())
      message = ""
    } catch { message = "Device storage error" }
  }
  func sync(credentials: [String: String]? = nil) async {
    guard !locked, !busy, credentials != nil || token != nil else { return }
    busy = true
    defer { busy = false }
    do {
      var access = token
      if let credentials {
        let reply = try await request(ticket == nil ? "auth/login" : "auth/2fa", nil, credentials)
        let login = try JSONDecoder().decode(Login.self, from: reply)
        if let t = login.ticket {
          ticket = t
          message = "Enter your authentication code"
          return
        }
        access = login.token
        ticket = nil
      }
      guard let access else { throw Problem.session }
      let feed = try JSONDecoder().decode(Feed.self, from: try await request("field/jobs", access))
      if !data.notes.isEmpty && feed.scope != data.scope { throw Problem.account }
      var copy = data
      copy.jobs = feed.jobs
      copy.scope = feed.scope
      copy.updated = Date()
      try commit(copy)
      if credentials != nil {
        try Storage.store(access)
        token = access
      }
      var blocked = Set<Int>()
      for note in data.notes {
        try Task.checkCancellation()
        if blocked.contains(note.job) { continue }
        do {
          let endpoint = note.action == nil ? "/notes" : "/actions"
          var payload = note.action ?? ["key":note.id, "text":note.text]
          if payload["kind"] == "media" && payload["data"] == nil {
            payload["data"] = try Data(contentsOf: Storage.media(note.id)).base64EncodedString()
          }
          _ = try await request(
            "field/jobs/" + String(note.job) + endpoint, access,
            payload)
          var next = data
          if let action = note.action, let i = next.jobs.firstIndex(where: { $0.id == note.job && $0.role == action["role"] }) {
            next.jobs[i].apply(action)
          }
          next.notes.removeAll { $0.id == note.id }
          try commit(next)
          if payload["kind"] == "media" { try? FileManager.default.removeItem(at: Storage.media(note.id)) }
        } catch Problem.network { blocked.insert(note.job) }
      }
      message = data.notes.isEmpty ? "Up to date" : "Review pending changes or retry"
    } catch Problem.account {
      message = "Pending notes belong to another account. Sign in with the original account."
    } catch Problem.session {
      token = nil
      ticket = nil
      try? Storage.store(nil)
      message = "Sign in again. Pending changes are saved."
    } catch Problem.disk { message = "Device storage error" } catch {
      message = "Could not sync. Check your connection and retry."
    }
    if automatic && !data.notes.isEmpty { schedule() }
  }
  func schedule() {
    let req = BGAppRefreshTaskRequest(identifier: "ca.plenum.field.sync")
    req.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
    try? BGTaskScheduler.shared.submit(req)
  }
}
